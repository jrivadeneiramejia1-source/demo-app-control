/* inventario.js — Módulo Inventario de la demo: bodega de consumibles con las compras adentro.
   Partes: Qué hay que hacer · Bodega (3 bodegas: Riohacha, Guamal y Bogotá, con traslados) · Movimientos · Pedidos de material · Compras · Proveedores · Conteo · Resumen.
   Las tareas salen solas de los datos:
     artículo agotado o bajo sin compra abierta  -> Pedir compra        (bodega)
     pedido de material pendiente               -> Entregar            (bodega)
     compra pedida                              -> Autorizar/Rechazar  (la Jefe; si vale el monto del Gerente o más, después el Gerente;
                                                                        si la pidió la Jefe, solo el Gerente; si la pide el Gerente, nace autorizada)
     compra autorizada                          -> Registrar compra    (Compras: proveedor, valor y foto de la factura)
     compra hecha                               -> Recibir             (bodega; si es de bodega, suma a la cantidad)
     compra sin autorización sin revisar        -> Revisar             (Jefe)
   La Jefe puede hacer cualquier paso (menos autorizar lo que ella misma pidió).
   El Gerente ve todo a detalle (resumen, compras, existencias, pedidos) sin lo operativo; autoriza lo que pide la Jefe y lo que
   llega al monto que él mismo fija (ajustesApp/compras). Todo se decide por NIVEL en el módulo (no por rol): la Jefe puede subir o bajar
   a cada persona (pide, compra, bodega, solo ver, sin acceso). Quien solo pide ve solo lo suyo (las reglas de Firebase lo exigen).
   Cada acción deja un aviso en la campana de quien sigue y, si tiene los avisos activados, una notificación en su teléfono.
   Usa las ayudas que app.js publica en window.App (se leen al usarlas, porque este archivo carga antes). */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const ABIERTA = ['pedido', 'por-proyecto', 'por-gerente', 'autorizado', 'comprado'];
  const SECCIONES = [['hacer', 'Qué hay que hacer'], ['existencias', 'Bodega'], ['movimientos', 'Movimientos'], ['solicitudes', 'Pedidos de material'], ['compras', 'Compras'], ['proveedores', 'Proveedores'], ['conteo', 'Conteo'], ['resumen', 'Resumen'], ['consultar', 'Consultar']];
  const SEC = Object.fromEntries(SECCIONES);
  const sec = (...ks) => ks.map(k => [k, SEC[k]]);
  // Qué partes ve cada nivel. El Gerente ve todo a detalle pero sin lo del día a día; quien solo pide ve lo suyo y las existencias;
  // quien solo ve, todo sin botones; la Jefe empieza por el Panorama (todo el inventario en una pantalla).
  const SECCIONES_NIVEL = {
    jefe: [['panorama', 'Panorama']].concat(SECCIONES),
    bodega: SECCIONES,
    compra: sec('hacer', 'existencias', 'compras', 'proveedores', 'solicitudes', 'movimientos', 'resumen', 'consultar'),
    coordina: sec('hacer', 'compras', 'proveedores', 'existencias', 'solicitudes', 'movimientos', 'resumen', 'consultar'),
    proyecto: [['hacer', 'Lo que me toca']].concat(sec('existencias', 'solicitudes', 'compras', 'movimientos')),
    pide: [['hacer', 'Lo mío']].concat(sec('existencias', 'solicitudes', 'compras')),
    ver: sec('existencias', 'movimientos', 'solicitudes', 'compras', 'resumen', 'consultar'),
    finanzas: sec('existencias', 'movimientos', 'solicitudes', 'compras', 'proveedores', 'resumen', 'consultar'),
    gerente: sec('resumen')
  };
  // Una sola lista para Inventario y las actas de Equipos. La etiqueta se guarda también
  // como foto del nombre al registrar la operación. Para agrupar manda el código.
  const esProyecto = () => perm() === 'proyecto';
  const proyectos = () => (D().proyectos || []).filter(p => !esProyecto() || p.coordinadorCorreo === persona().correo);
  const porCodigo = codigo => proyectos().find(p => p.codigo === codigo);
  const rotulo = p => `${p.codigo} · ${p.nombre}`;
  const vigentes = () => proyectos().filter(p => ['activo', 'campo'].includes(p.estado)).sort((a, b) => a.codigo.localeCompare(b.codigo));
  const nombreProyecto = x => {
    const p = x.proyectoId && porCodigo(x.proyectoId);
    return p ? rotulo(p) : x.proyecto || '';
  };
  const opcionesProyecto = registros => proyectos().map(rotulo).concat(registros.map(nombreProyecto));
  function elegirProyecto(id, anterior = {}) {
    const ops = [{ k: '', t: esProyecto() ? 'Escoge tu proyecto' : 'Oficina / sin proyecto' }, ...vigentes().map(p => ({ k: p.codigo, t: rotulo(p) }))];
    let actual = anterior.proyectoId || '';
    // Solo al corregir o atender un registro se puede conservar su texto anterior.
    if (!actual && anterior.proyecto && anterior.proyecto !== 'Oficina') {
      actual = 'anterior';
      ops.push({ k: actual, t: anterior.proyecto });
    } else if (actual && !ops.some(o => o.k === actual)) {
      ops.push({ k: actual, t: nombreProyecto(anterior) + ' (cerrado)', disabled: !['ehProy', 'rcProy'].includes(id) });
    }
    return UI.selectDesp({ id, etiqueta: 'Proyecto', actual, ops, clase: 'field' });
  }
  function datosProyecto(id, anterior = {}) {
    const codigo = valor(id);
    if (!codigo) return esProyecto() ? null : { proyectoId: '', proyecto: 'Oficina' };
    if (codigo === 'anterior') return { proyectoId: '', proyecto: anterior.proyecto };
    const p = porCodigo(codigo);
    if (['ehProy', 'rcProy'].includes(id) && anterior.proyectoId === codigo && p?.estado === 'cerrado') return { proyectoId: codigo, proyecto: anterior.proyecto };
    if (p && p.estado !== 'cerrado') return { proyectoId: p.codigo, proyecto: rotulo(p) };
    return null;
  }
  window.Proyectos = Object.freeze({ elegir: elegirProyecto, datos: datosProyecto, nombre: nombreProyecto, opciones: opcionesProyecto });
  const CATEGORIAS = ['EPP', 'Eléctricos', 'Cómputo', 'Accesorios', 'Papelería', 'Aseo', 'Cafetería', 'Refrigerios', 'Herramientas', 'Otro'];
  const UNIDADES = ['unidades', 'pares', 'cajas', 'resmas', 'rollos', 'galones', 'paquetes'];
  const SINGULAR = { unidades: 'unidad', pares: 'par', cajas: 'caja', resmas: 'resma', rollos: 'rollo', galones: 'galón', paquetes: 'paquete' };
  const EST_ART = { agotado: ['Agotado', 's-peligro', 'peligro'], bajo: ['Bajo del mínimo', 's-warn', 'org'], bien: ['Bien', 's-disco', 'disco'] };
  const EST_CO = {
    'por-proyecto': ['Por confirmar del proyecto', 's-org', 'org'],
    pedido: ['Por autorizar', 's-org', 'org'], 'por-gerente': ['Falta el Gerente', 's-org', 'org'], autorizado: ['Falta comprar', 's-listo', 'listo'], rechazado: ['Rechazada', 'none', 'pend'],
    comprado: ['Falta recibir', 's-listo', 'listo'], recibido: ['Recibida', 's-disco', 'disco'], 'sin-autorizar': ['Sin autorizar', 's-peligro', 'peligro']
  };
  const EST_SOL = { pendiente: ['En espera', 's-org', 'org'], parcial: ['Entregado en parte', 's-org', 'org'], entregada: ['Entregado', 's-disco', 'disco'], rechazada: ['No se entregó', 's-peligro', 'peligro'] };
  const MOTIVO_MOV = { traslado: 'Traslado entre bodegas', inicial: 'Cantidad inicial', compra: 'Compra recibida', entrega: 'Entrega', devolucion: 'Devolución', conteo: 'Ajuste por conteo', dano: 'Daño o pérdida', precio: 'Cambio de precio' };
  let seccion = 'hacer';
  const sub = { movimientos: 'todos', solicitudes: 'pendiente', compras: 'curso', bodega: 'todas', categoria: 'todas', bodMov: 'todas', bodSol: 'todas', bodCom: 'todas', bodCon: 'todas', bodHacer: 'todas', bodRes: 'todas', perRes: 'mes', diaRes: '', desdeRes: '', hastaRes: '' };
  let detReg = null;
  // Qué clave de filtro de bodega tiene cada parte (el Panorama la reinicia al llevar a una parte).
  const BOD_DE_SEC = { hacer: 'bodHacer', movimientos: 'bodMov', solicitudes: 'bodSol', compras: 'bodCom', conteo: 'bodCon', resumen: 'bodRes' };
  let guardando = false, preparando = 0, accion = null, pushPendientes = [], rolPintado = '';
  // Lo que la persona tenía en pantalla de cada artículo que se mueve (cantidad y costo): al guardar se revisa que nadie lo haya cambiado.
  let vistos = {};
  let filtroGerente = {};   // { lista: filtro que tenía }: lo que se le puso a la lista del Gerente al tocar una cifra, para devolverlo a como estaba
  const verArt = a => { if (a && a.id && !vistos[a.id]) vistos[a.id] = { cantidad: num(a.cantidad), costo: num(a.costo) }; };

  /* ---------- datos derivados ---------- */
  const num = v => Number(v) || 0;
  /** Cantidad válida de una línea de pedido o compra: entero entre 1 y 99.999; si no sirve, devuelve 0 (nunca negativo ni NaN). */
  const cantLinea = l => {
    const raw = l && typeof l === 'object' ? l.cantidad : l;
    if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') return 0;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= 99999 ? n : 0;
  };
  const esH = v => A().esH(v);
  const cantTxt = (n, unidad) => `${num(n)} ${num(n) === 1 ? (SINGULAR[unidad] || unidad || '') : (unidad || '')}`.trim();
  // Quien solo pide material NO ve cantidades: de cada artículo sabe solo si «Hay» o «No hay» (la colección «disponibilidad»; las reglas no le dejan leer «articulos»).
  // Esos «artículos» llevan `_hay: true` y una cantidad inventada (1 o 0) que NUNCA se muestra: sirve para que las listas sigan funcionando.
  const estadoArt = a => (a._hay ? (a.hay ? 'bien' : 'agotado') : num(a.cantidad) <= 0 ? 'agotado' : num(a.cantidad) <= num(a.minimo) ? 'bajo' : 'bien');
  const D = () => A().S.datos;
  const soloHay = () => !window.DEMO.funcionDe(persona(), 'veCantidades');
  const aHay = d => Object.assign({}, d, { cantidad: d.hay ? 1 : 0, minimo: 0, maximo: 1, costo: 0, _hay: true });
  const articulos = () => (soloHay() ? (D().disponibilidad || []).map(aHay) : D().articulos);
  /** «hay 5 pares» / «agotado»; para quien solo pide: «hay» / «no hay» (sin número). */
  const textoHay = a => (a._hay ? (a.hay ? 'hay' : 'no hay') : num(a.cantidad) > 0 ? 'hay ' + cantTxt(a.cantidad, a.unidad) : 'agotado');
  // Las 3 bodegas son siempre las mismas (Riohacha, Guamal y Bogotá). Un artículo viejo sin bodega se cuenta en Riohacha.
  const BODEGAS = window.DEMO.BODEGAS;
  const bodegaDe = a => (BODEGAS.includes(a?.bodega) ? a.bodega : 'Riohacha');
  const artPorId = id => window.UI.indice(articulos()).get(id) || null;
  // Las líneas de una compra (las compras viejas tienen una sola, sin lista).
  const lineasDe = c => {
    const l = Array.isArray(c.lineas) ? c.lineas.filter(x => x && typeof x === 'object') : [];
    return l.length ? l : [{ que: c.que, cantidad: num(c.cantidad), unidad: c.unidad, valor: num(c.valorAprox), articuloId: c.articuloId || '' }];
  };
  // Bodega de cada cosa. Con datos viejos (sin bodega guardada) NO se inventa una: movimiento y pedido toman la de su artículo; si no hay artículo, sale sin bodega.
  const bodegaMov = m => { if (BODEGAS.includes(m.bodega)) return m.bodega; const a = artPorId(m.articuloId); return a ? bodegaDe(a) : ''; };
  const bodegaSol = s => { if (BODEGAS.includes(s.bodega)) return s.bodega; const a = artPorId(s.articuloId); return a ? bodegaDe(a) : ''; };
  const bodegaSurteDe = s => (BODEGAS.includes(s.bodegaSurte) ? s.bodegaSurte : '');
  // «Artículo nuevo»: una línea de compra de algo que todavía no está en la bodega (`nuevo: true`, sin `articuloId`, con la bodega donde se crea al recibirla).
  const esNueva = l => l.nuevo === true && !l.articuloId && BODEGAS.includes(l.bodega);
  const vaABodega = l => !!l.articuloId || esNueva(l);
  /** El artículo de una línea: el real, o (si es nueva) uno VIRTUAL con lo que se crearía al recibirla (sin id; `_nuevo`). Sin bodega, null. */
  const artDeLinea = (l, c) => {
    if (l.articuloId) return artPorId(l.articuloId);
    if (!esNueva(l)) return null;
    return { id: '', nombre: l.que, unidad: l.unidad || 'unidades', categoria: l.categoria || (c && c.categoria) || 'Otro', cantidad: 0, costo: 0, minimo: 1, maximo: Math.max(2, num(l.cantidad)),
      ubicacion: '', proveedor: (c && c.proveedor) || '', codigo: '', bodega: l.bodega, _nuevo: true };
  };
  const bodegaLinea = l => { if (BODEGAS.includes(l.bodega)) return l.bodega; const a = l.articuloId ? artPorId(l.articuloId) : null; return a ? bodegaDe(a) : ''; };
  const bodegasPedidasCompra = c => Array.from(new Set(lineasDe(c).map(bodegaLinea).filter(Boolean)));
  // Una compra recibida: sus movimientos dicen a qué bodega entró cada línea (puede ser otra que la pedida). También los usa el Gerente en Resumen.
  const movsDeCompra = c => (c.estado === 'recibido' && (veMovs() || esGerente()) ? D().movimientos.filter(m => m.compraId === c.id && m.motivo === 'compra') : []);
  // Los movimientos de una línea (la `i`-ésima de la compra): el que juntó varias líneas en uno solo trae `partes` ({ i, cantidad }); los demás se reconocen por el artículo pedido (`lineaArticuloId`) o, si no lo trae, por el artículo.
  const movsDeLinea = (movs, l, i) => movs.filter(m => (Array.isArray(m.partes) ? m.partes.some(p => p.i === i) : m.lineaArticuloId ? m.lineaArticuloId === l.articuloId : m.articuloId === l.articuloId));
  const cantidadDeLinea = (m, i) => (Array.isArray(m.partes) ? m.partes.filter(p => p.i === i).reduce((s, p) => s + num(p.cantidad), 0) : num(m.cantidad));
  const bodegaRealLinea = (l, movs, i) => {
    const bs = vaABodega(l) ? movsDeLinea(movs, l, i).map(bodegaMov).filter(Boolean) : [];
    return bs.length ? bs[0] : bodegaLinea(l);
  };
  /** Las bodegas donde de verdad entró lo de una compra recibida (la pedida si no hay movimientos que ver). */
  const bodegasRealesCompra = c => { const movs = movsDeCompra(c); return Array.from(new Set(lineasDe(c).map((l, i) => bodegaRealLinea(l, movs, i)).filter(Boolean))); };
  // Las de cada línea y, si ya se recibió, también donde entró (para el filtro por bodega).
  const bodegasCompra = c => Array.from(new Set(bodegasPedidasCompra(c).concat(bodegasRealesCompra(c))));
  // Un pedido sale en el filtro de la bodega que lo pidió y en el de la que lo entregó; una compra, en el de cada bodega a la que va alguna línea.
  const bodegasSol = s => Array.from(new Set([bodegaSol(s), bodegaSurteDe(s), ...lineasSolicitud(s).map(l => l.bodegaSurte)].filter(Boolean)));
  // Una compra va a una sola sede si TODAS sus líneas van a esa misma bodega; si va a varias o sin bodega, es general ('').
  const sedeCompra = c => { const bs = lineasDe(c).map(bodegaLinea); return bs.length && bs[0] && bs.every(b => b === bs[0]) ? bs[0] : ''; };
  // Las bodegas de una tarea: la del artículo a reponer, la del pedido, o a las que va la compra.
  const bodsTarea = t => (t.sol ? bodegasSol(t.sol) : t.compra ? bodegasCompra(t.compra) : t.art ? [bodegaDe(t.art)] : []);
  const pillBod = b => (b ? A().pill(b, 's-pend', 'caja') : '');
  const compraAbierta = id => D().compras.find(c => ABIERTA.includes(c.estado) && (c.articuloId === id || lineasDe(c).some(l => l.articuloId === id))) || null;
  // «Pagaron más de lo autorizado»: más del 10 % sobre el valor aprobado.
  const sobrecosto = c => (['comprado', 'recibido'].includes(c.estado) && num(c.valorAprox) > 0 && num(c.valorReal) > num(c.valorAprox) * 1.1 ? { pct: Math.round((num(c.valorReal) / num(c.valorAprox) - 1) * 100) } : null);
  const persona = () => A().S.persona;
  // En la demo con personas de prueba se nombra a la persona (Andrés B.); con cuentas propias, el rol (Bodega), porque puede haber varias.
  // Con varias personas en un mismo rol (por ejemplo, 3 Gerentes) se dice el rol; si hay una sola, su nombre.
  const nombreRol = rol => { rol = ROL_DE[rol] || rol; const ps = window.DEMO.PERSONAS.filter(x => x.rol === rol), r = window.DEMO.rolDe(rol); return persona() && persona().prueba && ps.length === 1 ? ps[0].corto : (r ? r.rolTxt : rol); };
  const perm = () => A().permiso('inventario');
  const esJefe = () => perm() === 'jefe';
  const esGerente = () => perm() === 'gerente';
  const esAdminRol = () => !!(persona() && persona().rol === 'admin');
  const esBodega = () => perm() === 'bodega';                     // la Jefe no opera la bodega
  // Quien solo pide material no ve «Compras» si no puede pedir compras ni tiene compras suyas de antes (en ese caso, solo las lee). Lo que no puede usar no se muestra.
  const secciones = () => {
    if (!persona() || perm() === 'no') return [];
    if (esGerente()) {
      const s = [['resumen', 'Resumen']];
      if (D().solicitudes.some(esMio) || D().compras.some(esMio)) s.push(['hacer', 'Lo mío']);
      return s.concat([['proyectos', 'Proyectos']]);
    }
    if (esAdminRol()) return sec('existencias', 'movimientos', 'solicitudes', 'compras', 'proveedores', 'resumen', 'consultar').concat([['proyectos', 'Proyectos'], ['kits', 'Kits']]);
    const s = SECCIONES_NIVEL[perm()] || SECCIONES_NIVEL.ver;
    if (perm() !== 'pide') return s.concat([['proyectos', 'Proyectos']], gestionaKits() ? [['kits', 'Kits']] : []);
    return perm() === 'pide' && !puedoPedirCompra() && !D().compras.some(esMio) ? s.filter(x => x[0] !== 'compras') : s;
  };
  // La Jefe con cuenta propia comparte la primera decisión con Coordinación.
  const primeraFirma = () => esCoordinador() || (persona()?.real && (esJefe() || persona().rol === 'jefe'));
  const esCoordinador = () => perm() === 'coordina';
  const esGerenteGeneral = () => esGerente() && A().tieneExtra('general');
  const ROL_DE = { coordina: 'coordcompras', gerente: 'gerente', jefe: 'jefe', compras: 'compras', asistente: 'asistente' };   // papel -> rol (para nombrarlo y avisarle)
  const autorizadorDe = c => (c.estado === 'por-gerente' || c.pideRol === 'coordcompras' ? 'gerente' : 'coordina');
  const nombreAutorizador = c => persona().prueba || autorizadorDe(c) === 'gerente' ? nombreRol(autorizadorDe(c))
    : c.pideRol === 'jefe' ? 'Coordinación de compras o Gerencia general' : 'la Jefe o Coordinación de compras';
  const responsable = c => porCodigo(c.proyectoId)?.coordinadorCorreo || '';
  const porCotizar = c => c.estado === 'pedido' && !!responsable(c) && (c.confirmaCorreo !== responsable(c) || !(c.totalConfirmado > 0));
  const porConfirmar = c => c.estado === 'por-proyecto' && esProyecto() && responsable(c) === persona().correo;
  const estadoCompra = c => porCotizar(c) ? ['Pedido', 's-org', 'org'] : EST_CO[c.estado];
  const esPorAutorizar = c => (c.estado === 'pedido' && !porCotizar(c)) || c.estado === 'por-gerente';
  // Nadie decide lo suyo (se compara el correo que dejó la compra al crearse; las de antes, sin correo, por el nombre).
  // «Lo mío»: por la cuenta que lo pidió (pideUid) y, en lo viejo que no la trae, por el nombre (dos personas pueden llamarse igual).
  const esMio = x => (x.pideCorreo ? String(x.pideCorreo).toLowerCase() === String((persona() || {}).correo || '').toLowerCase() : x.pideUid ? x.pideUid === window.nube.uid() : x.pide === (persona() || {}).nombre);
  const esMiaLaCompra = c => (c.pideCorreo ? c.pideCorreo === persona().correo : c.pide === persona().nombre);
  const puedoDecidir = c => esPorAutorizar(c) && !esMiaLaCompra(c)
    && (esGerenteGeneral() || (primeraFirma() && autorizadorDe(c) === 'coordina' && !(c.pideRol === 'jefe' && !esCoordinador())));
  const meCorresponde = c => puedoDecidir(c) && (!esGerenteGeneral() || autorizadorDe(c) === 'gerente');
  const comproYo = c => !!c.compradaPorCorreo && String(c.compradaPorCorreo).toLowerCase() === String((persona() || {}).correo || '').toLowerCase();
  const puedoRecibir = c => puedoHacer('asistente') && !comproYo(c);
  // Qué papel hace la persona en el flujo, según su NIVEL (no su rol): así sirve también cuando la Jefe le sube o le baja el nivel.
  const miFuncion = () => (esJefe() ? 'jefe' : esGerenteGeneral() ? 'gerente' : esGerente() ? '' : perm() === 'bodega' ? 'asistente' : perm() === 'compra' ? 'compras' : perm() === 'coordina' ? 'coordina' : '');
  // Bodega con el permiso extra «compra» también hace y registra compras (como Compras).
  const hagoCompras = () => perm() === 'compra' || (perm() === 'bodega' && A().tieneExtra('compra'));
  // Quién puede hacer una tarea: la persona con ese papel; el Gerente general también hace lo de la Coordinadora. La Jefe puede decidir y revisar.
  const puedoHacer = rol => miFuncion() === rol || (rol === 'compras' && hagoCompras()) || (rol === 'coordina' && (primeraFirma() || esGerenteGeneral()));
  const esMia = t => t.tipo === 'autorizar' ? meCorresponde(t.compra) : t.tipo === 'revisar' ? primeraFirma() : !(t.tipo === 'recibir' && t.compra && !puedoRecibir(t.compra)) && (miFuncion() === t.rol || (t.rol === 'compras' && hagoCompras()));
  const veTodo = () => perm() !== 'pide';                                       // quien solo pide ve solo lo suyo
  const veMovs = () => veTodo() && !esGerente();                                // el Gerente ve el resumen, no cada movimiento
  const puedeInforme = () => ['bodega', 'coordina', 'compra', 'finanzas', 'jefe', 'gerente'].includes(perm()) || (esAdminRol() && perm() !== 'no');
  const btnInforme = () => (puedeInforme() ? boton('informe', 'Informe', 'hojas') : '');
  const puedoPedirMaterial = () => ['proyecto', 'pide', 'finanzas', 'coordina', 'compra', 'bodega', 'gerente'].includes(perm());   // la Jefe no opera; el Gerente sí pide material
  // Piden COMPRAS: los Gerentes, Bodega, Compras y la Coordinadora (la Jefe no opera). Los demás solo piden MATERIAL.
  const puedoPedirCompra = () => !esJefe() && window.DEMO.funcionDe(persona(), 'pideCompra');
  // Marcas que exigen las reglas al pedir: la cuenta, su correo y la hora del servidor (no se pueden inventar).
  const misMarcas = () => ({ pideUid: window.nube.uid(), pideCorreo: window.nube.correo(), creadoEn: window.nube.ahoraServidor() });
  const ahora = () => new Date().toISOString();
  /** El día (AAAA-MM-DD) en hora del teléfono (Colombia). Los movimientos se guardan en hora universal: a las 7 p. m. del 30 ya figuran como del mes siguiente. */
  const diaLocal = f => {
    const t = String(f || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const d = new Date(t);
    return isNaN(d) ? t.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const texto = (...partes) => partes.filter(Boolean).join(' ').toLowerCase();

  /* ---------- código del artículo, vista de tabla, clase ABC y qué contar hoy ---------- */
  const normCod = v => String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const LS_VISTA = 'inv.vista';
  const ancho = () => { try { return window.matchMedia('(min-width: 900px)').matches; } catch (e) { return false; } };
  const leerVista = () => { try { return localStorage.getItem(LS_VISTA) === 'tabla' ? 'tabla' : 'tarjetas'; } catch (e) { return 'tarjetas'; } };
  const guardarVista = v => { try { localStorage.setItem(LS_VISTA, v === 'tabla' ? 'tabla' : 'tarjetas'); } catch (e) { /* sin guardar: igual se ve */ } };
  const vistaTabla = () => !soloHay() && leerVista() === 'tabla';   // en el teléfono la tabla se mueve de lado con el dedo
  let ordenT = { col: '', dir: 1 };
  const verAbc = () => perm() !== 'pide';       // la clase sale de los movimientos, que quien solo pide no ve
  /** Clase ABC con lo que salió de la bodega en 90 días (entregas y daños; los traslados no), valorizado: A = lo que suma el 80 % del valor,
      B = el 15 % siguiente y C = el resto (lo que no salió nada, también). Sin ninguna salida, todo queda sin clase. */
  function abcDe() {
    const desde = Date.now() - 90 * 86400000, valores = new Map();
    D().movimientos.forEach(m => {
      if (m.tipo !== 'salida' || !['entrega', 'dano'].includes(m.motivo) || !(Date.parse(m.fecha) >= desde)) return;
      const a = artPorId(m.articuloId); if (!a) return;
      valores.set(a.id, (valores.get(a.id) || 0) + (m.valor != null ? num(m.valor) : Math.abs(num(m.cantidad)) * num(a.costo)));
    });
    const total = Array.from(valores.values()).reduce((x, v) => x + v, 0), out = new Map();
    let antes = 0;
    Array.from(valores.entries()).sort((x, y) => y[1] - x[1]).forEach(([id, v]) => { const p = total ? antes / total : 1; out.set(id, { clase: p < 0.8 ? 'A' : p < 0.95 ? 'B' : 'C', valor: v, pct: total ? v / total : 0 }); antes += v; });
    articulos().forEach(a => { if (!out.has(a.id)) out.set(a.id, { clase: total ? 'C' : '', valor: 0, pct: 0 }); });
    return out;
  }
  // Cada cuántos días se cuenta un artículo según su clase.
  const FREC_CONTEO = { A: 30, B: 90, C: 180 };
  /** Último conteo de un artículo: la fecha que se guarda al contarlo (cuadre o no) o, en datos viejos, su último ajuste por conteo. */
  const ultimoConteoDe = a => {
    const fs = D().movimientos.filter(m => m.articuloId === a.id && m.motivo === 'conteo').map(m => diaLocal(m.fecha));
    if (/^\d{4}-\d{2}-\d{2}$/.test(a.ultimoConteo || '')) fs.push(a.ultimoConteo);
    return fs.sort().pop() || '';
  };
  /** Lo que ya toca contar (nunca contado o pasado su plazo), lo más valioso y lo más viejo primero. */
  function porContarHoy() {
    const abc = abcDe();
    return articulos().map(a => { const clase = (abc.get(a.id) || {}).clase || 'C', u = ultimoConteoDe(a), hace = u ? -A().diasHasta(u) : null; return { a, clase, u, hace, debe: hace == null || hace >= FREC_CONTEO[clase] }; })
      .filter(x => x.debe).sort((x, y) => x.clase.localeCompare(y.clase) || (y.hace == null ? 1e9 : y.hace) - (x.hace == null ? 1e9 : x.hace) || String(x.a.nombre).localeCompare(String(y.a.nombre)));
  }
  const HOY_MAX = 10;
  /** Hasta 10 por bodega (los más urgentes de cada una); antes eran 10 en total y una bodega con mucho atraso tapaba a las otras. */
  const hoyPorBodega = lista => BODEGAS.map(b => [b, lista.filter(x => bodegaDe(x.a) === b).slice(0, HOY_MAX)]).filter(([, l]) => l.length);
  const contarHoyDe = bod => (hoyPorBodega(porContarHoy()).find(([b]) => b === bod) || [0, []])[1].map(x => x.a.id);

  /* ---------- proveedores ---------- */
  const PESOS_NIT = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  /** Dígito de verificación de un NIT (el de la DIAN): cada cifra, de derecha a izquierda, se multiplica por su peso y se suma;
      el resto de dividir esa suma entre 11 es el dígito (si el resto es 0 o 1, ese mismo; si no, 11 menos el resto). */
  const dvNit = base => { const sum = String(base).split('').reverse().reduce((t, c, i) => t + Number(c) * PESOS_NIT[i], 0), r = sum % 11; return r > 1 ? 11 - r : r; };
  /** Lee el NIT que escribió la persona: devuelve { nit } (vacío si no escribió nada) o { error } diciendo cómo arreglarlo. */
  function leerNit(txt) {
    const t = String(txt == null ? '' : txt).replace(/[.\s]/g, '').replace(/[–—−]/g, '-');
    if (!t) return { nit: '' };
    const m = /^(\d{5,15})-(\d)$/.exec(t);
    if (!m) {
      if (/^\d{6,16}$/.test(t) && Number(t.slice(-1)) === dvNit(t.slice(0, -1))) return { error: `Escríbelo con guion antes del último número: ${t.slice(0, -1)}-${t.slice(-1)}.` };
      if (/^\d{5,15}$/.test(t)) return { error: `Falta el dígito de verificación. Si ${t} es el NIT sin dígito, escríbelo así: ${t}-${dvNit(t)}.` };
      return { error: 'El NIT va con su dígito de verificación después de un guion, sin puntos. Ejemplo: 900000001-2.' };
    }
    const bueno = dvNit(m[1]);
    if (Number(m[2]) !== bueno) return { error: `El dígito de verificación no cuadra: el NIT ${m[1]} termina en -${bueno}, no en -${m[2]}.` };
    return { nit: m[1] + '-' + m[2] };
  }
  const provs = () => D().proveedores || [];
  const normNom = v => String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /** El mismo artículo: mismo nombre (sin mayúsculas ni tildes) y misma unidad. */
  const mismoArt = (x, y) => normNom(x.nombre) === normNom(y.nombre) && String(x.unidad || '') === String(y.unidad || '');
  /** Los mismos artículos que hay en las OTRAS bodegas. */
  const gemelos = a => articulos().filter(x => x.id !== a.id && bodegaDe(x) !== bodegaDe(a) && mismoArt(x, a));
  /** Dónde está lo de un pedido: `a` (el artículo del pedido), `todos` (ese y sus iguales de otras bodegas), `propio` (el de la bodega pedida, si la tiene),
      cuánto hay allí (`hayPed`) y `otras`: los artículos de las OTRAS bodegas que tienen algo. Sin artículo, null. */
  const dondeSol = s => {
    if (soloHay()) return null;   // quien solo pide no ve cuánto hay en cada bodega
    const a = artPorId(s.articuloId); if (!a) return null;
    const todos = [a].concat(gemelos(a)).sort((x, y) => BODEGAS.indexOf(bodegaDe(x)) - BODEGAS.indexOf(bodegaDe(y)));
    const ped = bodegaSol(s), propio = todos.find(x => bodegaDe(x) === ped) || null;
    return { a, todos, ped, propio, hayPed: propio ? num(propio.cantidad) : 0, otras: todos.filter(x => x !== propio && num(x.cantidad) > 0) };
  };
  const textoOtras = d => d.otras.map(x => `En ${bodegaDe(x)} hay ${cantTxt(x.cantidad, x.unidad)}.`).join(' ');
  /** «No alcanza: en Riohacha hay 0 pares. En Bogotá hay 10 pares.» */
  const avisoNoAlcanza = (d, final) => `<div class="aviso warn"><span><b>No alcanza:</b> en ${esH(d.ped)} hay ${esH(cantTxt(d.hayPed, d.a.unidad))}.${d.otras.length ? ' ' + esH(textoOtras(d)) : ''}${final || ''}</span></div>`;
  /** Los botones para entregar un pedido: «Entregar» si la bodega pedida alcanza; si no, «Entregar lo que hay» y un «Entregar desde X» por cada otra bodega que tenga. */
  const botonesEntregar = (s, d) => {
    const id = ` data-id="${esH(s.id)}"`;
    if (d.hayPed >= num(s.cantidad)) return boton('entregar', 'Entregar', 'entrega', id, 'primary small');
    return (d.hayPed > 0 ? boton('entregar', `Entregar lo que hay (${d.hayPed})`, 'entrega', id, 'primary small') : '')
      + d.otras.map(x => boton('entregar', `Entregar desde ${bodegaDe(x)}`, 'entrega', `${id} data-desde="${esH(x.id)}"`, d.hayPed > 0 ? 'small' : 'primary small')).join('');
  };
  /** Otras bodegas donde SOBRA de este artículo (más que su mínimo): se puede traer con un traslado. */
  const sobraEnOtras = a => gemelos(a).map(x => ({ x, bod: bodegaDe(x), sobra: num(x.cantidad) - num(x.minimo) })).filter(o => o.sobra > 0).sort((p, q) => q.sobra - p.sobra);
  const textoSobra = a => sobraEnOtras(a).map(o => `En ${o.bod} hay ${cantTxt(o.x.cantidad, o.x.unidad)}.`).join(' ');
  const botonesTraer = a => (esBodega() ? sobraEnOtras(a).map(o => boton('traer', `Traer de ${o.bod}`, 'entrega', ` data-id="${esH(o.x.id)}" data-dest="${esH(bodegaDe(a))}" data-cant="${Math.max(1, Math.min(o.sobra, num(a.maximo) - num(a.cantidad)))}"`)).join('') : '');
  /** Para qué bodega se pidió lo que movió un movimiento: la `bodegaPedida` (entrega desde otra bodega) o, en una compra que llegó a otra bodega, la del artículo pedido (`lineaArticuloId`). */
  const bodegaPedidaMov = m => { if (BODEGAS.includes(m.bodegaPedida)) return m.bodegaPedida; const x = m.lineaArticuloId ? artPorId(m.lineaArticuloId) : null; return x ? bodegaDe(x) : ''; };
  /** Dónde entra lo que llegó de un artículo a la bodega `dest`: él mismo, el mismo artículo de esa bodega (mismo nombre y unidad), o uno nuevo allí. Si ya hay uno con otra unidad, un error. */
  const destinoLlegada = (a, dest) => {
    if (!a._nuevo && bodegaDe(a) === dest) return { art: a };   // un artículo nuevo (virtual) todavía no está en ninguna bodega: se busca su igual en `dest`
    const d = articulos().find(x => x.id !== a.id && bodegaDe(x) === dest && normNom(x.nombre) === normNom(a.nombre));
    if (d && !mismoArt(d, a)) return { error: `En la bodega de ${dest} ya hay «${d.nombre}» en otra unidad (${d.unidad}). Cámbiale la unidad o el nombre antes de recibirlo allí.` };
    return d ? { art: d } : { nuevo: true };
  };
  /** El texto del botón de recibir, con la bodega a la que va cuando se sabe. */
  const textoRecibir = c => {
    const bods = bodegasCompra(c);
    if (lineasDe(c).length > 1) return bods.length === 1 ? `Recibir la compra en ${bods[0]}` : 'Recibir la compra';
    return c.articuloId || esNueva(lineasDe(c)[0]) ? (bods.length === 1 ? `Recibir en bodega de ${bods[0]}` : 'Recibir en bodega') : 'Marcar como recibida';
  };
  const sinPunto = t => String(t).replace(/[.\s]+$/, '');   // para unir un motivo al aviso sin dejar «..»
  const recorta = (t, max) => (String(t).length > max ? String(t).slice(0, max - 1) + '…' : String(t));
  const provPorNombre = n => provs().find(p => normNom(p.nombre) === normNom(n)) || null;
  const nitSolo = n => String(n || '').split('-')[0];
  const veProv = () => ['compra', 'coordina', 'bodega', 'jefe', 'finanzas', 'gerente'].includes(perm()) || esAdminRol();
  // Agrega y cambia proveedores quien hace las compras (Compras, la Jefe y Bodega con el extra «compra»: lo mismo que piden las reglas).
  const gestionaProv = () => puedoHacer('compras');
  const HECHAS = ['comprado', 'recibido', 'sin-autorizar'];
  const delAnio = f => String(f || '').slice(0, 4) === A().hoyISO().slice(0, 4);
  /** Compras ya hechas a un proveedor: las que guardan su id y, en las de antes (solo con el nombre escrito), las del mismo nombre. */
  const comprasDe = p => D().compras.filter(c => HECHAS.includes(c.estado) && (c.proveedorId ? c.proveedorId === p.id : normNom(c.proveedor) === normNom(p.nombre)))
    .sort((x, y) => String(y.fechaCompra).localeCompare(String(x.fechaCompra)));
  function statsProv(p) {
    const cs = comprasDe(p);
    return { cs, n: cs.length, anio: cs.filter(c => delAnio(c.fechaCompra)).reduce((t, c) => t + num(c.valorReal), 0), ultima: cs.length ? cs[0].fechaCompra : '' };
  }
  /** Último precio pagado por cada artículo en las compras de ese proveedor (con el anterior, para ver si subió). Lo pagado se anota por toda la compra:
      en una compra con varios artículos se reparte según lo que valía cada uno al pedirlo. `cs` va de la más nueva a la más vieja. */
  function preciosProv(cs) {
    const por = new Map();
    cs.forEach(c => {
      const ls = lineasDe(c), suma = ls.reduce((t, l) => t + num(l.valor), 0), pagado = num(c.valorReal), factor = pagado > 0 && suma > 0 ? pagado / suma : 1;
      ls.forEach(l => {
        const pag = ls.length === 1 ? pagado : Math.round(num(l.valor) * factor);
        if (!(num(l.cantidad) > 0) || !(pag > 0)) return;
        const k = normNom(l.que), cada = Math.round(pag / num(l.cantidad)), x = por.get(k);
        if (!x) por.set(k, { que: l.que, cada, fecha: c.fechaCompra, previo: 0 });
        else if (!x.previo) { x.previo = cada; x.previoFecha = c.fechaCompra; }
      });
    });
    return Array.from(por.values()).sort((x, y) => String(x.que).localeCompare(String(y.que), 'es'));
  }

  /** Lista de tareas pendientes, de la más urgente a la menos. */
  function tareas() {
    const d = D(), out = [];
    articulos().forEach(a => {
      const e = estadoArt(a);
      if (e !== 'bien' && !compraAbierta(a.id)) out.push({ tipo: 'pedir', rol: 'asistente', urg: e === 'agotado' ? 0 : 5, art: a, sug: Math.max(1, num(a.maximo) - num(a.cantidad)) });
    });
    d.solicitudes.filter(pedidoAbierto).forEach(s => {
      const a = artPorId(s.articuloId), d = dondeSol(s);
      out.push({ tipo: 'entregar', rol: 'asistente', urg: 1, sol: s, art: a, alcanza: !!d && d.hayPed >= num(s.cantidad) });
    });
    d.compras.forEach(c => {
      const a = c.articuloId ? artPorId(c.articuloId) : null;
      if (porCotizar(c)) out.push({ tipo: 'cotizar', rol: 'compras', urg: 1, compra: c });
      else if (esPorAutorizar(c)) {
        out.push({ tipo: 'autorizar', rol: autorizadorDe(c), urg: a && estadoArt(a) === 'agotado' ? 0 : 2, compra: c, art: a });
      }
      else if (c.estado === 'autorizado') out.push({ tipo: 'comprar', rol: 'compras', urg: 3, compra: c, art: a });
      else if (c.estado === 'comprado') out.push({ tipo: 'recibir', rol: 'asistente', urg: 3, compra: c, art: a });
      else if (c.estado === 'sin-autorizar' && !c.revisada) out.push({ tipo: 'revisar', rol: 'coordina', urg: 4, compra: c, art: a });
    });
    return out.sort((x, y) => x.urg - y.urg);
  }

  /** Números para Inicio y para la insignia de la pestaña. */
  function resumen() {
    const d = D(), p = persona();
    // Bodega ve las 3 bodegas en la pantalla, pero en Inicio («Lo que me toca») y en la insignia cuenta solo lo de su sede (y compras generales sin bodega).
    const soloMiBod = perm() === 'bodega' && p;
    const miBod = soloMiBod ? window.DEMO.sedeDe(p) : '';
    const deMiBod = t => {
      if (!soloMiBod || t.rol !== 'asistente') return true;
      const bs = bodsTarea(t);
      return !bs.length || bs.includes(miBod);
    };
    return {
      faltan: articulos().filter(a => estadoArt(a) !== 'bien' && (!soloMiBod || bodegaDe(a) === miBod)).length,
      porEntregar: d.solicitudes.filter(s => s.estado === 'pendiente' && (!soloMiBod || !bodegaSol(s) || bodegaSol(s) === miBod)).length,
      porConfirmar: d.compras.filter(porConfirmar).length,
      porCotizar: d.compras.filter(porCotizar).length,
      porAutorizar: d.compras.filter(esPorAutorizar).length,
      primeraFirma: !!p && primeraFirma(),
      porAutorizarMias: p ? d.compras.filter(meCorresponde).length : 0,
      porComprar: d.compras.filter(c => c.estado === 'autorizado').length,
      enCurso: d.compras.filter(c => ABIERTA.includes(c.estado)).length,
      sinAutorizar: d.compras.filter(c => c.estado === 'sin-autorizar' && !c.revisada).length,
      misPedidos: p ? d.solicitudes.filter(s => pedidoAbierto(s) && esMio(s)).length + d.compras.filter(c => esMio(c) && ABIERTA.includes(c.estado)).length : 0,
      mias: esProyecto() ? d.compras.filter(porConfirmar).length : tareas().filter(t => esMia(t) && deMiBod(t)).length
    };
  }

  /* ---------- pintar ---------- */
  window.addEventListener('app:persona-cambio', () => { rolPintado = ''; });
  function iniciarRol() {
    const p = persona();
    if (!p) return;
    // Al cambiar de persona se vuelve a la primera parte (cada rol ve partes distintas).
    // Si tiene nivel «bodega» y no escogió «mi bodega» en el teléfono, la app abre filtrada en su sede (y puede cambiar a «Todas las bodegas»).
    const claveP = p.rol + '/' + perm() + '/' + p.correo;
    if (rolPintado === claveP) return;
    rolPintado = claveP;
    const secs = secciones();
    if (secs.length) seccion = secs[0][0];
    const bodIni = perm() === 'bodega' ? (leerMiBodega(true) || window.DEMO.sedeDe(p)) : 'todas';
    sub.bodega = bodIni;
    sub.bodHacer = bodIni;
    sub.categoria = 'todas';
  }
  function irA(s) {
    if (!persona() || perm() === 'no') return false;
    iniciarRol();
    if (!secciones().some(x => x[0] === s)) return false;
    seccion = s;
    return true;
  }
  function irSeccion(k) {
    if (!irA(k)) return false;
    A().S.filtro.inventario = '';
    if ($('qInventario')) $('qInventario').value = '';
    A().pintarTodo();
    return true;
  }
  const seccionActual = () => {
    if (persona()) iniciarRol();
    return seccion;
  };
  function pintar() {
    const App = A(), S = App.S;
    if (!S.persona) return;
    iniciarRol();
    const secs = secciones();
    if (!secs.length) return;
    const f = S.filtro.inventario;
    Object.keys(filtroGerente).forEach(k => { sub[k] = filtroGerente[k]; delete filtroGerente[k]; });
    if (f === 'agotado' || f === 'bajo') seccion = 'existencias';
    else if (f === 'entregar' || f === 'compras' || f === 'mios') seccion = 'hacer';
    if (!secs.some(x => x[0] === seccion)) seccion = secs[0][0];
    $('btnPedirMaterial').hidden = !puedoPedirMaterial(); $('btnPedirCompra').hidden = !puedoPedirCompra();
    $('btnPedirMaterial').parentElement.hidden = $('btnPedirMaterial').hidden && $('btnPedirCompra').hidden;
    // Quien hace las compras «hace» una compra (la Coordinadora la autoriza antes); los demás la piden. El Gerente general la hace y nace autorizada.
    $('btnPedirCompraTxt').textContent = hagoCompras() || esGerenteGeneral() ? 'Hacer una compra' : 'Pedir una compra';
    const arts = articulos();
    // Quien solo pide material ve «lo que no hay» y SUS pedidos en espera (no las cifras de toda la bodega: no son suyas ni puede hacer nada con ellas).
    const cifrasAgot = soloHay() ? [{ k: 'v-ago', n: arts.filter(a => !a.hay).length, lbl: perm() === 'pide' ? 'Lo que no hay' : 'Artículos que no hay', icono: 'aviso', tono: 'peligro', filtro: 'agotado' }] : [
      { k: 'v-ago', n: arts.filter(a => estadoArt(a) === 'agotado').length, lbl: 'Agotados', icono: 'aviso', tono: 'peligro', filtro: 'agotado' },
      { k: 'v-baj', n: arts.filter(a => estadoArt(a) === 'bajo').length, lbl: 'Bajos del mínimo', icono: 'caja', tono: 'sol', filtro: 'bajo' }];
    App.tablero('inventario', cifrasAgot.slice(0, esProyecto() ? 1 : 2).concat(esProyecto() ? [
      { k: 'v-proy', n: resumen().porConfirmar, lbl: 'Por confirmar', icono: 'carrito', tono: 'org', filtro: 'compras' },
      { k: 'v-mis', n: resumen().misPedidos, lbl: 'Tus pedidos en curso', icono: 'entrega', tono: 'listo', filtro: 'mios' }
    ] : perm() === 'pide' ? [
      { k: 'v-mis', n: resumen().misPedidos, lbl: 'Tus pedidos en espera', icono: 'entrega', tono: 'listo', filtro: 'mios' }
    ] : [
      { k: 'v-ent', n: S.datos.solicitudes.filter(pedidoAbierto).length, lbl: 'Pedidos por entregar', icono: 'entrega', tono: 'listo', filtro: 'entregar' },
      { k: 'v-com', n: S.datos.compras.filter(c => ABIERTA.includes(c.estado)).length, lbl: 'Compras en curso', icono: 'carrito', tono: 'org', filtro: 'compras' }
    ]));
    const mias = resumen().mias;
    $('invSecciones').innerHTML = secs.map(([k, n]) => `<button type="button" class="chip" data-sec="${k}" aria-pressed="${seccion === k}">${esH(n)}${k === 'hacer' && mias ? ` <span class="n">${mias}</span>` : ''}</button>`).join('');
    const q = $('qInventario');
    q.hidden = !['proyectos', 'existencias', 'movimientos', 'compras', 'proveedores'].includes(seccion);
    q.placeholder = seccion === 'proyectos' ? 'Código, nombre o coordinador' : seccion === 'movimientos' ? 'Buscar artículo, persona o proyecto' : seccion === 'compras' ? 'Buscar compra, proveedor o persona' : seccion === 'proveedores' ? 'Buscar proveedor, NIT o contacto' : 'Buscar artículo, categoría o ubicación';
    const c = $('invContenido');
    if (['proyectos', 'articulos', 'existenciasProyecto', 'disponibilidad', 'compras', 'solicitudes', 'movimientos'].some(App.cargando) || (seccion === 'proveedores' && App.cargando('proveedores'))) { UI.poner(c, UI.esqueleto(seccion === 'movimientos' ? 5 : 3, true, seccion === 'movimientos' ? 'fila' : undefined)); return; }
    $('vInventario').classList.toggle('ancha', seccion === 'consultar' || (seccion === 'existencias' && vistaTabla() && ancho()));
    const html = { proyectos: htmlProyectos, panorama: htmlPanorama, hacer: esProyecto() ? htmlCoordinador : (perm() === 'pide' || esGerente()) ? htmlMios : () => htmlTareas(f), existencias: () => htmlExistencias(f), movimientos: htmlMovimientos, solicitudes: htmlSolicitudes, compras: htmlCompras, kits: htmlKits, proveedores: htmlProveedores, conteo: htmlConteo, resumen: htmlResumen, consultar: htmlConsultar }[seccion];
    if (UI.poner(c, html())) window.llenarIconos(c);
    resolverEnlace();
  }

  const subChips = (clave, ops, etiqueta) => window.UI.selectDesp({
    etiqueta: etiqueta || 'Filtrar',
    id: 'invSub-' + clave,
    aria: etiqueta || 'Filtrar',
    ops: ops.map(([k, t, n]) => ({ k, t, n })),
    actual: sub[clave],
    attrs: `data-sub-sel="${esH(clave)}"`
  });
  /** Filtro «Todas las bodegas / Riohacha / Guamal / Bogotá» con el número de cada una. `lista`: lo que se cuenta; `bodsDe(x)`: las bodegas de cada cosa (lo que no tiene bodega solo cuenta en «Todas»). */
  const chipsBodega = (clave, lista, bodsDe, total) => subChips(clave, [['todas', 'Todas las bodegas', total == null ? lista.length : total]].concat(BODEGAS.map(b => [b, b, lista.filter(x => bodsDe(x).includes(b)).length])), 'Bodega');
  const enBodFiltro = (clave, bods) => sub[clave] === 'todas' || bods.includes(sub[clave]);
  const barraBotones = botones => botones.length ? `<div class="row acciones-inv">${botones.join('')}</div>` : '';
  const boton = (accionId, txt, icono, extra, clase) => `<button class="btn ${clase || 'small'}" type="button" data-accion="${accionId}"${extra || ''}>${icono ? `<span data-ico="${icono}"></span>` : ''}${esH(txt)}</button>`;

  /* --- Qué hay que hacer --- */
  function htmlTareas(f) {
    let lista = tareas();
    if (f === 'entregar') lista = lista.filter(t => t.tipo === 'entregar');
    if (f === 'compras') lista = lista.filter(t => ['cotizar', 'autorizar', 'comprar', 'recibir'].includes(t.tipo));
    const sinBodega = lista, chips = chipsBodega('bodHacer', sinBodega, bodsTarea);
    lista = lista.filter(t => enBodFiltro('bodHacer', bodsTarea(t)));
    const mias = lista.filter(esMia), otras = lista.filter(t => !esMia(t));
    const filtroTxt = f === 'entregar' ? ' (solo pedidos por entregar)' : f === 'compras' ? ' (solo compras en curso)' : '';
    let h = '';
    // Con dos o más artículos por reponer, una sola compra con todos (en vez de una por artículo).
    const nBajos = sinBodega.filter(esMia).filter(t => t.tipo === 'pedir').length;
    if (nBajos >= 2 && puedoPedirCompra() && !f) h += barraBotones([boton('pedirbajo', `Pedir compra de todo lo bajo (${nBajos})`, 'carrito', '', 'primary')]);
    h += chips;
    if (esJefe()) {
      // La Jefe con cuenta propia también decide y revisa.
      const grupos = {};
      lista.forEach(t => { const rol = esMia(t) ? 'jefe' : t.rol; (grupos[rol] = grupos[rol] || []).push(t); });
      const orden = ['jefe', 'coordina', 'compras', 'asistente', 'gerente'];
      if (lista.length && !primeraFirma()) h += '<p class="meta">Ves lo que le toca a cada área (solo lectura).</p>';
      h += Object.keys(grupos).sort((a, b) => orden.indexOf(a) - orden.indexOf(b)).map(rol =>
        `<div class="section-label">${rol === 'jefe' ? 'Te toca a ti' : 'Le toca a ' + esH(nombreRol(rol))} (${grupos[rol].length})${esH(filtroTxt)}</div>
         <div class="list">${grupos[rol].map(tarjeta).join('')}</div>`).join('');
      return h + (lista.length ? '' : UI.vacio('checkCirculo', 'Nada pendiente', sub.bodHacer === 'todas' ? 'La bodega y las compras están al día.' : `En la bodega de ${sub.bodHacer} no hay nada pendiente.`));
    }
    h += `<div class="section-label">Te toca a ti (${mias.length})${esH(filtroTxt)}</div>`;
    h += mias.length ? `<div class="list">${mias.map(tarjeta).join('')}</div>` : UI.vacio('checkCirculo', 'Nada pendiente para ti', 'Cuando algo te toque, aparece aquí con su botón y te llega un aviso.');
    if (otras.length) h += `<div class="section-label">Le toca a otras personas (${otras.length})</div><div class="list">${otras.map(tarjeta).join('')}</div>`;
    return h;
  }

  // Una tarea: qué pasa, con qué datos, y el botón para hacerla (solo si la persona puede hacerla).
  function tarjeta(t) {
    const App = A(), pill = App.pill, cop = App.cop;
    const a = t.art, c = t.compra, s = t.sol;
    let icono, tono, titulo, detalle = [], extra = '', botones = '';
    if (t.tipo === 'pedir') {
      const e = estadoArt(a);
      icono = 'carrito'; tono = e === 'agotado' ? 'peligro' : 'org';
      titulo = `Pedir compra: ${a.nombre}`;
      detalle.push(e === 'agotado' ? 'Se agotó' : `Quedan ${cantTxt(a.cantidad, a.unidad)} y el mínimo es ${num(a.minimo)}`, a.ubicacion);
      extra = pill(EST_ART[e][0], EST_ART[e][1]);
      if (sobraEnOtras(a).length) extra += `<span class="meta">${esH(textoSobra(a))}</span>`;
      botones = boton('pedir', `Pedir compra (${cantTxt(t.sug, a.unidad)})`, 'carrito', ` data-id="${esH(a.id)}"`, 'primary small') + botonesTraer(a);
    } else if (t.tipo === 'entregar' && Array.isArray(s.lineas)) {
      icono = 'entrega'; tono = s.estado === 'parcial' ? 'listo' : 'org';
      titulo = 'Entregar a ' + s.pide + ': ' + s.articulo;
      detalle.push(cantidadSolicitud(s), s.paraQue, s.proyecto);
      botones = boton('entregar', 'Entregar', 'entrega', ' data-id="' + esH(s.id) + '"', 'primary small') + accionFaltantes(s);
    } else if (t.tipo === 'entregar') {
      const unidad = a ? a.unidad : '', d = dondeSol(s), base = d ? (d.propio || d.a) : null;
      icono = 'entrega'; tono = t.alcanza ? 'listo' : 'org';
      titulo = `Entregar a ${s.pide}: ${s.articulo}`;
      detalle.push(cantTxt(s.cantidad, unidad), s.paraQue, s.proyecto, 'pidió ' + App.hace(s.fecha));
      if (!d) extra = pill('El artículo ya no existe en bodega', 's-peligro', 'aviso');
      else if (!t.alcanza) extra = avisoNoAlcanza(d, compraAbierta(base.id) ? ' Ya hay una compra en curso.' : '');
      else extra = pill(`Hay ${cantTxt(d.hayPed, d.a.unidad)}`, 's-disco', 'check');
      if (d) {
        botones = botonesEntregar(s, d) +
          (t.alcanza || compraAbierta(base.id) ? '' : boton('pedir', 'Pedir compra', 'carrito', ` data-id="${esH(base.id)}" data-sol="${esH(s.id)}" data-cant="${esH(Math.max(num(s.cantidad) - d.hayPed, num(base.maximo) - num(base.cantidad), 1))}"`));
      }
      botones += boton('noentregar', 'No entregar', '', ` data-id="${esH(s.id)}"`, 'ghost small');
    } else if (t.tipo === 'cotizar') {
      icono = 'carrito'; tono = 'org';
      titulo = 'Cotizar · ' + c.que;
      detalle.push(nombreProyecto(c), c.pide, c.motivoDevolucion);
      botones = boton('cotizar', 'Cotizar', 'carrito', ` data-id="${esH(c.id)}"`, 'primary small');
    } else if (t.tipo === 'autorizar') {
      icono = 'carrito'; tono = 'org';
      titulo = `${c.estado === 'por-gerente' ? 'Autorizar (segundo paso)' : 'Autorizar compra'}: ${a ? a.nombre : c.que}`;
      detalle.push(cantTxt(c.cantidad, c.unidad), 'aprox. ' + cop(c.valorAprox), 'pidió ' + c.pide, c.paraQue);
      if (a && estadoArt(a) !== 'bien') extra = pill(estadoArt(a) === 'agotado' ? 'En bodega: agotado' : `En bodega: quedan ${cantTxt(a.cantidad, a.unidad)}`, EST_ART[estadoArt(a)][1]);
      if (c.pideRol === 'coordcompras') extra += pill('La pidió el Coordinador de compras: la autoriza el Gerente general', 's-pend', 'info');
      if (c.estado === 'por-gerente') extra += pill(`Ya tiene la primera autorización${c.autorizaJefe ? ' (' + c.autorizaJefe + ')' : ''}: falta el Gerente general`, 's-pend', 'info');
      botones = boton('autorizar', 'Autorizar', 'check', ` data-id="${esH(c.id)}"`, 'primary small') + boton('rechazar', 'Rechazar', '', ` data-id="${esH(c.id)}"`, 'ghost small');
    } else if (t.tipo === 'comprar') {
      icono = 'carrito'; tono = 'listo';
      titulo = `Comprar: ${a ? a.nombre : c.que}`;
      detalle.push(cantTxt(c.cantidad, c.unidad), 'autorizada por ' + (c.autoriza || 'quien autoriza'), 'aprox. ' + cop(c.valorAprox));
      botones = boton('comprar', 'Registrar compra', 'carrito', ` data-id="${esH(c.id)}"`, 'primary small');
    } else if (t.tipo === 'recibir') {
      icono = 'caja'; tono = 'disco';
      const nuevas = lineasDe(c).filter(esNueva);
      titulo = a ? `Recibir en bodega: ${a.nombre}` : nuevas.length ? `Recibir en bodega: ${c.que}` : `Recibir y entregar: ${c.que}`;
      detalle.push(cantTxt(c.cantidad, c.unidad), `comprado en ${c.proveedor || 'proveedor sin nombre'}`, c.fechaCompra ? App.fechaCorta(c.fechaCompra) : '', c.valorReal ? cop(c.valorReal) : '');
      if (!a && nuevas.length) extra = `<span class="meta">${esH(nuevas.length === 1 && lineasDe(c).length === 1 ? `Artículo nuevo: se crea en la bodega de ${nuevas[0].bodega} al recibirla.` : `Incluye ${nuevas.length === 1 ? 'un artículo nuevo' : nuevas.length + ' artículos nuevos'}: se crea${nuevas.length === 1 ? '' : 'n'} en la bodega al recibirla.`)}</span>`;
      else if (!a) extra = `<span class="meta">No va a bodega: se entrega a ${esH(c.pide)}.</span>`;
      botones = boton('recibir', textoRecibir(c), 'caja', ` data-id="${esH(c.id)}"`, 'primary small');
    } else {
      icono = 'aviso'; tono = 'peligro';
      titulo = `Compra sin autorización: ${c.que}`;
      detalle.push(cop(c.valorReal || c.valorAprox), 'compró ' + c.pide, c.proveedor);
      extra = '<span class="meta">Nadie la autorizó antes de comprarla. Habla con quien compró y márcala como revisada.</span>';
      botones = boton('revisada', 'Marcar como revisada', 'check', ` data-id="${esH(c.id)}"`, 'small');
    }
    extra += bodsTarea(t).map(pillBod).join('');
    const detalleBtn = c ? boton('vercompra', 'Ver detalle', '', ` data-id="${esH(c.id)}"`, 'ghost small') : s ? boton('versol', 'Ver detalle', '', ` data-id="${esH(s.id)}"`, 'ghost small') : '';
    // Nadie autoriza ni rechaza lo que pidió.
    const puede = t.tipo === 'autorizar' ? puedoDecidir(c) : puedoHacer(t.rol) && (t.tipo !== 'recibir' || puedoRecibir(c));
    const pie = puede ? botones + detalleBtn : App.pill('Le toca a ' + (t.tipo === 'autorizar' ? nombreAutorizador(c) : nombreRol(t.rol)), 'none', 'persona') + detalleBtn;
    return `<div class="card tarea st-${tono}">
      <div class="tarea-cab"><span class="ico t-${tono}" aria-hidden="true">${window.ico(icono)}</span>
        <div class="tarea-t"><b>${esH(titulo)}</b><span class="meta">${esH(detalle.filter(Boolean).join(' · '))}</span></div></div>
      ${extra}
      <div class="tarea-pie">${pie}</div>
    </div>`;
  }

  /* --- Lo mío (quien solo pide) --- */
  function htmlCoordinador() {
    const pendientes = D().compras.filter(porConfirmar);
    const mios = D().solicitudes.filter(s => esMio(s) && s.estado === 'pendiente').map(tarjetaSolicitud)
      .concat(D().compras.filter(c => esMio(c) && ABIERTA.includes(c.estado) && !porConfirmar(c)).map(tarjetaCompra));
    return `<div class="section-label">Por confirmar del proyecto (${pendientes.length})</div>
      <div class="list">${pendientes.map(tarjetaCompra).join('') || '<p class="meta">No tienes cotizaciones pendientes.</p>'}</div>
      <div class="section-label">Tus pedidos en curso (${mios.length})</div>
      <div class="list">${mios.join('') || '<p class="meta">No tienes otros pedidos en curso.</p>'}</div>` + htmlProyectos(true);
  }
  function htmlMios() {
    const sols = D().solicitudes.filter(esMio).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const comps = D().compras.filter(esMio).sort((a, b) => String(b.fechaPedido).localeCompare(String(a.fechaPedido)));
    let h = `<div class="section-label">Tus pedidos de material (${sols.length})</div>`;
    h += sols.length ? `<div class="list">${sols.map(tarjetaSolicitud).join('')}</div>` : UI.vacio('caja', 'No has pedido material', 'Toca «Pedir material» y la encargada de bodega te lo entrega.');
    if (!puedoPedirCompra() && !comps.length) return h + '<p class="meta">Pides material a la bodega. Las compras las piden la Jefe, los Gerentes, Bodega, Compras y la Coordinadora.</p>';
    h += `<div class="section-label">Tus compras pedidas (${comps.length})</div>`;
    h += comps.length ? `<div class="list">${comps.map(tarjetaCompra).join('')}</div>` : UI.vacio('carrito', hagoCompras() ? 'No has hecho compras' : 'No has pedido compras', hagoCompras() ? 'Toca «Hacer una compra»: le llega el aviso a quien autoriza y, cuando la autorice, la compras.' : 'Toca «Pedir una compra»: le llega el aviso a quien autoriza.');
    return h;
  }

  /* --- Existencias --- */
  const vistaToggle = tabla => `<div class="vista-toggle" role="group" aria-label="Cómo ver los artículos"><button type="button" data-accion="vista" data-id="tarjetas" aria-pressed="${!tabla}">Tarjetas</button><button type="button" data-accion="vista" data-id="tabla" aria-pressed="${tabla}">Tabla</button></div>`;
  const tarjetaArt = a => {
    const App = A();
    if (a._hay || esProyecto()) return `<button type="button" class="card art st-${a.hay ? 'disco' : 'peligro'}" data-accion="verart" data-id="${esH(a.id)}">
        <span class="card-head"><span class="card-title">${esH(a.nombre)}</span>${App.pill(a._hay ? (a.hay ? 'Hay' : 'No hay') : textoHay(a), a.hay ? 's-disco' : 's-peligro', a.hay ? 'check' : 'aviso')}</span>
        <span class="card-sub">${esH([a.codigo ? 'Cód. ' + a.codigo : '', a.categoria, 'Bodega ' + bodegaDe(a)].filter(Boolean).join(' · '))}</span></button>`;
    const e = estadoArt(a), st = EST_ART[e], abierta = compraAbierta(a.id);
    const pct = Math.max(0, Math.min(100, Math.round(num(a.cantidad) / Math.max(1, num(a.maximo)) * 100)));
    const pctMin = Math.max(0, Math.min(100, Math.round(num(a.minimo) / Math.max(1, num(a.maximo)) * 100)));
    return `<button type="button" class="card art st-${st[2]}" data-accion="verart" data-id="${esH(a.id)}">
        <span class="card-head"><span class="card-title">${esH(a.nombre)}</span>${App.pill(st[0], st[1])}</span>
        <span class="card-sub">${esH([a.codigo ? 'Cód. ' + a.codigo : '', a.categoria, 'Bodega ' + bodegaDe(a), a.ubicacion].filter(Boolean).join(' · '))}</span>
        <span class="nivel"><span class="nivel-n">${esH(num(a.cantidad))} <small>${esH(a.unidad)}</small></span>
          <span class="barra n-${e}" role="img" aria-label="${esH(`${num(a.cantidad)} de ${num(a.maximo)}; mínimo ${num(a.minimo)}`)}"><i style="width:${pct}%"></i><b style="left:${pctMin}%"></b></span>
          <span class="meta">mínimo ${esH(num(a.minimo))} · máximo ${esH(num(a.maximo))}</span></span>
        <span class="docs">${App.pill('Aprox. ' + App.cop(a.costo) + ' c/u', 's-pend')}${abierta ? App.pill('Compra en curso: ' + EST_CO[abierta.estado][0].toLowerCase(), 's-listo', 'carrito') : ''}</span>
      </button>`;
  };
  // Tabla de existencias (solo en pantallas anchas): cada encabezado ordena, el encabezado queda fijo al bajar y el total suma lo que se ve.
  const COLS_T = [['codigo', 'Código'], ['nombre', 'Artículo'], ['categoria', 'Categoría'], ['bodega', 'Bodega'], ['ubicacion', 'Ubicación'], ['cantidad', 'Hay', 1], ['minimo', 'Mín.', 1], ['maximo', 'Máx.', 1],
    ['valor', 'Valor en bodega', 1], ['abc', 'ABC'], ['estado', 'Estado']];
  function htmlTabla(vis, abc) {
    const App = A(), cols = COLS_T.filter(([k]) => k !== 'abc' || verAbc());
    const valorDe = a => num(a.cantidad) * num(a.costo);
    const val = { codigo: a => a.codigo || '', nombre: a => a.nombre, categoria: a => a.categoria, bodega: a => bodegaDe(a), ubicacion: a => a.ubicacion || '', cantidad: a => num(a.cantidad), minimo: a => num(a.minimo), maximo: a => num(a.maximo),
      valor: valorDe, abc: a => ({ A: 1, B: 2, C: 3 })[(abc.get(a.id) || {}).clase] || 4, estado: a => ({ agotado: 0, bajo: 1, bien: 2 })[estadoArt(a)] };
    const filas = vis.slice();
    if (ordenT.col && val[ordenT.col]) { const g = val[ordenT.col]; filas.sort((x, y) => { const p = g(x), r = g(y); return (typeof p === 'number' ? p - r : String(p).localeCompare(String(r), 'es', { numeric: true })) * ordenT.dir || String(x.nombre).localeCompare(String(y.nombre)); }); }
    const th = ([k, t, n]) => { const act = ordenT.col === k; return `<th scope="col"${n ? ' class="num"' : ''} aria-sort="${act ? (ordenT.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-orden" data-accion="ordenar" data-id="${k}">${esH(t)}<span aria-hidden="true">${act ? (ordenT.dir > 0 ? ' ▲' : ' ▼') : ''}</span></button></th>`; };
    const fila = a => {
      const e = estadoArt(a), st = EST_ART[e], c = abc.get(a.id) || {};
      return `<tr data-accion="verart" data-id="${esH(a.id)}" class="fila-${e}"><td class="mono">${esH(a.codigo || '')}</td><td><button type="button" class="fila-nombre" data-accion="verart" data-id="${esH(a.id)}">${esH(a.nombre)}</button></td>
        <td>${esH(a.categoria)}</td><td>${esH(bodegaDe(a))}</td><td>${esH(a.ubicacion || '')}</td><td class="num"><b>${esH(num(a.cantidad))}</b> <small>${esH(a.unidad)}</small></td><td class="num">${esH(num(a.minimo))}</td><td class="num">${esH(num(a.maximo))}</td>
        <td class="num">${esH(App.cop(valorDe(a)))}</td>${verAbc() ? `<td>${c.clase ? `<span class="abc abc-${c.clase}" title="${esH(`Clase ${c.clase}: salieron ${App.cop(c.valor)} en 90 días`)}">${c.clase}</span>` : '—'}</td>` : ''}<td>${App.pill(st[0], st[1])}</td></tr>`;
    };
    const total = filas.reduce((x, a) => x + valorDe(a), 0);
    return `<div class="tabla-inv-wrap"><table class="tabla-inv"><thead><tr>${cols.map(th).join('')}</tr></thead><tbody>${filas.map(fila).join('')}</tbody>
      <tfoot><tr><th scope="row" colspan="8">Total de ${filas.length} ${filas.length === 1 ? 'artículo' : 'artículos'}</th><td class="num"><b>${esH(App.cop(total))}</b></td><td colspan="${cols.length - 9}"></td></tr></tfoot></table></div>`;
  }
  function htmlExistencias(f) {
    const q = $('qInventario').value.trim().toLowerCase();
    const orden = { agotado: 0, bajo: 1, bien: 2 };
    const todos = articulos().slice().sort((a, b) => (orden[estadoArt(a)] - orden[estadoArt(b)]) || String(a.nombre).localeCompare(String(b.nombre)));
    const nq = normCod(q);   // «BOT-040» o «bot 040» también encuentran el código BOT040
    const baseBod = todos.filter(a => (!['agotado', 'bajo'].includes(f) || f === estadoArt(a)) && (sub.bodega === 'todas' || bodegaDe(a) === sub.bodega));
    const cats = Array.from(new Set(baseBod.map(a => a.categoria).filter(Boolean).concat(sub.categoria !== 'todas' ? [sub.categoria] : []))).sort((a, b) => String(a).localeCompare(String(b), 'es'));
    const vis = baseBod.filter(a => (sub.categoria === 'todas' || a.categoria === sub.categoria) && (!q || texto(a.nombre, a.categoria, bodegaDe(a), a.ubicacion, a.proveedor, a.codigo).includes(q) || (nq.length >= 3 && a.codigo && normCod(a.codigo).includes(nq))));
    const tabla = !esProyecto() && vistaTabla();
    let h = `<div class="row acciones-inv barra-vista">${boton('escanear', 'Escanear código', 'codigo', ' data-id=""')}${soloHay() || esProyecto() ? '' : vistaToggle(tabla)}</div>`;
    const btsEx = esBodega()
      ? [boton('nuevoart', 'Agregar artículo', 'mas'), boton('entrada', 'Registrar entrada', 'importar'), boton('salida', 'Registrar salida', 'entrega'),
          boton('bdexcel', 'Descargar base de datos', 'excel'),
          `<label class="btn small foto-btn"><span data-ico="importar"></span>Subir Excel<input id="invArchivo" class="archivo-oculto" type="file" accept=".xlsx,.xls,.csv"></label>`]
      : (puedeInforme() ? [boton('bdexcel', 'Descargar base de datos', 'excel')] : []);
    if (puedeInforme()) btsEx.push(btnInforme());
    h += barraBotones(btsEx);
    if (esBodega() && errorEx) h += `<div class="err" role="alert">${esH(errorEx)}</div>`;
    if (esBodega() && previaEx) h += htmlPreviaEx();
    const filBod = subChips('bodega', [['todas', 'Todas las bodegas', todos.length]].concat(BODEGAS.map(b => [b, b, todos.filter(a => bodegaDe(a) === b).length])), 'Bodega');
    const filCat = (cats.length > 1 || sub.categoria !== 'todas')
      ? window.UI.filtroDesp({ etiqueta: 'Categoría', id: 'invCatSel', aria: 'Filtrar por categoría', actual: sub.categoria, attrs: 'data-sub-sel="categoria"',
        ops: [{ k: 'todas', t: 'Todas las categorías', n: baseBod.length }].concat(cats.map(c => ({ k: c, t: c, n: baseBod.filter(a => a.categoria === c).length }))) })
      : '';
    h += `<div class="filtros-barra">${filBod}${filCat}</div>`;
    h += `<div class="count" aria-live="polite">${vis.length === todos.length ? todos.length + ' artículos' : vis.length + ' de ' + todos.length + ' artículos'}</div>`;
    if (!vis.length) return h + UI.vacio('vacio', 'No hay artículos con ese filtro', f ? 'Toca otra vez la cifra de arriba para ver todo.' : '');
    return h + (tabla ? htmlTabla(vis, verAbc() ? abcDe() : new Map()) : `<div class="list">${vis.map(tarjetaArt).join('')}</div>`);
  }

  /* --- Movimientos --- */
  /** «Traslado de Riohacha a Guamal» (sin flechas): la salida va de su bodega a la otra y la entrada, de la otra a la suya. Vacío si no es un traslado con bodegas conocidas. */
  const textoTraslado = m => {
    const mia = bodegaMov(m), otra = BODEGAS.includes(m.bodegaOtra) ? m.bodegaOtra : '';
    if (m.motivo !== 'traslado' || !mia || !otra) return '';
    return m.tipo === 'salida' ? `Traslado de ${mia} a ${otra}` : `Traslado de ${otra} a ${mia}`;
  };
  function htmlMovimientos() {
    const App = A();
    const q = $('qInventario').value.trim().toLowerCase();
    const todos = D().movimientos.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const bodsM = m => [bodegaMov(m)].filter(Boolean);
    const bodOk = m => enBodFiltro('bodMov', bodsM(m)), tipoOk = m => sub.movimientos === 'todos' || m.tipo === sub.movimientos;
    const cuenta = t => todos.filter(m => bodOk(m) && m.tipo === t).length;
    const vis = todos.filter(m => bodOk(m) && tipoOk(m) && (!q || texto(m.articulo, m.persona, m.proyecto, m.por, m.nota, bodegaMov(m), m.bodegaOtra, m.bodegaPedida, m.motivoBodega).includes(q)));
    let h = barraBotones(esBodega() ? [boton('entrada', 'Registrar entrada', 'importar'), boton('salida', 'Registrar salida', 'entrega')] : []);
    h += `<div class="filtros-barra">${subChips('movimientos', [['todos', 'Todos los tipos', todos.filter(bodOk).length], ['entrada', 'Entradas', cuenta('entrada')], ['salida', 'Salidas', cuenta('salida')], ['ajuste', 'Ajustes', cuenta('ajuste')]], 'Tipo')}${chipsBodega('bodMov', todos.filter(tipoOk), bodsM)}</div>`;
    if (!vis.length) return h + UI.vacio('historial', 'No hay movimientos', sub.bodMov === 'todas' ? 'Aquí queda cada entrada y salida de la bodega.' : `No hay movimientos de la bodega de ${sub.bodMov} con ese filtro.`);
    const pg = UI.pagina(`mov|${sub.movimientos}|${sub.bodMov}|${q}`, vis.map(m => {
      const a = artPorId(m.articuloId), u = a ? a.unidad : '', mia = bodegaMov(m);
      const tono = m.tipo === 'entrada' ? 'disco' : m.tipo === 'salida' ? 'listo' : 'org';
      const pedidaMov = bodegaPedidaMov(m), paraOtra = pedidaMov && pedidaMov !== mia ? `${m.motivo === 'compra' ? 'comprado' : 'pedido'} para ${pedidaMov}` : '';
      return `<div class="card mov st-${tono}">
        <div class="card-head"><div class="card-title">${esH(m.articulo)}</div><span class="mov-n t-${tono}">${esH(signoMov(m))}</span></div>
        <span class="meta">${esH([textoTraslado(m) || MOTIVO_MOV[m.motivo] || m.motivo, m.persona ? (m.tipo === 'salida' ? 'a ' : 'de ') + m.persona : '', paraOtra, m.proyecto, 'quedan ' + cantTxt(m.saldo, u)].filter(Boolean).join(' · '))}</span>
        ${m.motivoBodega ? `<span class="meta">${esH((m.tipo === 'entrada' ? 'Por qué llegó a otra bodega: ' : 'Por qué salió de otra bodega: ') + m.motivoBodega)}</span>` : ''}
        <span class="meta">${esH(`Registró ${m.por} ${App.hace(m.fecha)}`)}${m.nota ? ' · ' + esH(m.nota) : ''}</span>
        ${mia ? `<span class="docs">${pillBod(mia)}</span>` : ''}
      </div>`;
    }), { n: 50 });
    return h + `<div class="list">${pg.html}</div>${pg.mas}`;
  }

  /* --- Pedidos de material --- */
  function tarjetaSolicitud(s) {
    const App = A(), d = Array.isArray(s.lineas) ? null : dondeSol(s), e = EST_SOL[s.estado] || ['Sin estado', 'none', 'pend'];
    const acciones = Array.isArray(s.lineas) && pedidoAbierto(s) && puedeEntregar()
      ? boton('entregar', 'Entregar', 'entrega', ' data-id="' + esH(s.id) + '"', 'primary small') + accionFaltantes(s)
      : s.estado === 'pendiente' && esBodega() && d ? botonesEntregar(s, d) + boton('noentregar', 'No entregar', '', ` data-id="${esH(s.id)}"`, 'ghost small') : '';
    const pie = acciones + boton('versol', 'Ver detalle', '', ` data-id="${esH(s.id)}"`, 'ghost small');
    const pedida = bodegaSol(s), surte = bodegaSurteDe(s);
    return `<div class="card tarea st-${e[2]}">
      <div class="card-head"><div class="card-title">${esH(s.articulo)}</div>${App.pill(e[0], e[1])}</div>
      <span class="meta">${esH([cantidadSolicitud(s), 'pidió ' + s.pide, s.paraQue, s.proyecto, App.hace(s.fecha)].filter(Boolean).join(' · '))}</span>
      ${pedida ? `<span class="docs">${pillBod(pedida)}</span>` : ''}
      ${s.estado === 'pendiente' && d && d.hayPed < num(s.cantidad) ? avisoNoAlcanza(d) : ''}
      ${s.estado === 'pendiente' && !esBodega() ? App.pill('Le toca a ' + nombreRol('asistente') + ' entregarlo', 'none', 'persona') : ''}
      ${s.estado === 'entregada' ? `<span class="meta">Entregó ${esH(s.entregadaPor)} ${esH(App.hace(s.fechaEntrega))}${s.motivo ? '. ' + esH(s.motivo) : ''}</span>` : ''}
      ${s.estado === 'entregada' && surte && surte !== pedida ? `<span class="meta">${esH(`Salió de ${surte}${s.motivoBodega ? ': ' + s.motivoBodega : ''}`)}</span>` : ''}
      ${s.estado === 'rechazada' && s.motivo ? `<span class="meta">Motivo: ${esH(s.motivo)}</span>` : ''}
      <div class="tarea-pie">${pie}</div>
    </div>`;
  }
  /** El detalle de un pedido: sus datos y su recorrido, armado con lo que el pedido mismo guarda (quien solo pide no ve los movimientos) y con las compras que nacieron de él, si puede verlas. */
  function verSolicitud(s) {
    s = A().detallePersona(s);
    const App = A(), e = EST_SOL[s.estado] || ['Sin estado', 'none', 'pend'], pedida = bodegaSol(s), surte = bodegaSurteDe(s);
    const otra = !!surte && surte !== pedida, compras = D().compras.filter(c => c.solicitudId === s.id);
    const pasos = [{ fecha: s.fecha, titulo: `Pidió ${cantidadSolicitud(s)} de ${s.articulo}`, quien: s.pide, detalle: [pedida ? `para la bodega de ${pedida}` : '', s.paraQue, s.proyecto].filter(Boolean).join(' · ') }];
    if (s.estado === 'entregada') {
      if (otra) pasos.push({ fecha: s.fechaEntrega, titulo: `Salió de la bodega de ${surte}`, quien: s.entregadaPor, detalle: s.motivoBodega });
      pasos.push({ fecha: s.fechaEntrega, titulo: 'Se entregó', quien: s.entregadaPor, detalle: s.motivo });
    } else if (s.estado === 'rechazada') pasos.push({ fecha: s.fechaEntrega, titulo: 'No se entregó', quien: s.entregadaPor, detalle: s.motivo });
    compras.forEach(c => historial(c).forEach(h => pasos.push({ fecha: h.fecha, titulo: h.texto, quien: h.por, detalle: `compra de ${c.que}` })));
    const tl = App.lineaTiempo('sol-' + s.id, pasos, { orden: 'viejo', reiniciar: true });
    abrirAccion({
      titulo: s.articulo, sub: `${cantidadSolicitud(s)}${pedida ? ' para la bodega de ' + pedida : ''} · pidió ${s.pide}`,
      campos: `<div class="row">${App.pill(e[0], e[1])}${pillBod(pedida)}${otra ? App.pill('Salió de ' + surte, 's-pend', 'caja') : ''}</div>
        <dl class="datos">
          <dt>Pidió</dt><dd>${esH(s.pide)} ${esH(App.hace(s.fecha))}</dd>
          ${s.paraQue ? `<dt>Para qué</dt><dd>${esH(s.paraQue)}${s.proyecto ? ' (' + esH(s.proyecto) + ')' : ''}</dd>` : ''}
          ${pedida ? `<dt>Bodega pedida</dt><dd>${esH(pedida)}</dd>` : ''}
          ${s.estado === 'entregada' ? `<dt>Entregó</dt><dd>${esH(s.entregadaPor)} ${esH(App.hace(s.fechaEntrega))}</dd>` : ''}
          ${otra ? `<dt>Salió de</dt><dd>${esH(surte)}${s.motivoBodega ? ': ' + esH(s.motivoBodega) : ''}</dd>` : ''}
          ${s.motivo ? `<dt>${s.estado === 'rechazada' ? 'Motivo' : 'Nota'}</dt><dd>${esH(s.motivo)}</dd>` : ''}
        </dl>
        ${compras.length ? `<div class="tarea-pie">${compras.map(c => boton('vercompra', `Ver la compra: ${c.que}`, '', ` data-id="${esH(c.id)}"`, 'ghost small')).join('')}</div>` : ''}
        ${tablaSolicitud(s)}${accionFaltantes(s)}<div class="section-label">Cómo va</div>${tl.ol}`
    });
  }
  function htmlSolicitudes() {
    const todas = D().solicitudes.filter(s => veTodo() || esMio(s)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const bodOk = s => enBodFiltro('bodSol', bodegasSol(s)), estOk = s => sub.solicitudes === 'todos' || s.estado === sub.solicitudes;
    const cuenta = e => todas.filter(s => bodOk(s) && s.estado === e).length;
    const vis = todas.filter(s => estOk(s) && bodOk(s));
    let h = `<div class="filtros-barra">${subChips('solicitudes', [['pendiente', 'En espera', cuenta('pendiente')], ['parcial', 'Entregados en parte', cuenta('parcial')], ['entregada', 'Entregados', cuenta('entregada')], ['rechazada', 'No entregados', cuenta('rechazada')], ['todos', 'Todos los estados', todas.filter(bodOk).length]], 'Estado')}${chipsBodega('bodSol', todas.filter(estOk), bodegasSol)}</div>`;
    if (!veTodo()) h = '<p class="meta">Aquí ves solo tus pedidos.</p>' + h;
    return h + (vis.length ? `<div class="list">${vis.map(tarjetaSolicitud).join('')}</div>` : UI.vacio('caja', 'No hay pedidos aquí', 'Cambia el filtro de arriba o pide material.'));
  }

  /* --- Compras --- */
  /** «llegó a Bogotá»: una compra recibida cuyo artículo entró a una bodega distinta de la pedida (se sabe por sus movimientos). */
  const llegoAOtra = c => {
    if (c.estado !== 'recibido' || !veMovs()) return '';
    const bs = Array.from(new Set(D().movimientos.filter(m => m.compraId === c.id && (m.lineaArticuloId || BODEGAS.includes(m.bodegaPedida))).map(bodegaMov).filter(Boolean)));
    return bs.length ? 'llegó a ' + bs.join(' y ') : '';
  };
  function tarjetaCompra(c) {
    const App = A(), e = estadoCompra(c) || ['Sin estado', 'none', 'pend'];
    const valor = c.valorReal ? App.cop(c.valorReal) : 'aprox. ' + App.cop(totalLineas(c)), bods = bodegasCompra(c);
    return `<button type="button" class="card tarea st-${e[2]}" data-accion="vercompra" data-id="${esH(c.id)}">
      <span class="card-head"><span class="card-title">${esH(c.que)}</span>${App.pill(e[0], e[1], c.estado === 'sin-autorizar' ? 'aviso' : '')}</span>
      <span class="meta">${esH([lineasDe(c).length > 1 ? `${lineasDe(c).length} artículos` : cantTxt(c.cantidad, c.unidad), c.categoria, valor, c.proyectoId].filter(Boolean).join(' · '))}</span>
      <span class="meta">${esH([`Pidió ${c.pide} el ${App.fechaCorta(c.fechaPedido || c.fechaCompra)}`, c.proveedor, bods.length ? 'va a ' + bods.join(' y ') : c.articuloId ? 'va a bodega' : '', llegoAOtra(c)].filter(Boolean).join(' · '))}</span>
      <span class="docs">${bods.map(pillBod).join('')}${c.factura ? App.pill('Con foto de factura', 's-pend', 'camara') : ''}${c.estado === 'sin-autorizar' && c.revisada ? App.pill('Revisada', 's-pend', 'check') : ''}${esPorAutorizar(c) ? App.pill('Le toca a ' + nombreAutorizador(c), 'none', 'persona') : ''}${sobrecosto(c) ? App.pill(`Pagó ${sobrecosto(c).pct} % más de lo autorizado`, 's-peligro', 'aviso') : ''}${c.pideRol === 'gerente' ? App.pill('La pidió el Gerente', 's-pend', 'info') : ''}</span>
    </button>`;
  }
  function htmlCompras() {
    const q = $('qInventario').value.trim().toLowerCase();
    const todas = D().compras.filter(c => veTodo() || esMio(c)).sort((a, b) => String(b.fechaPedido || b.fechaCompra).localeCompare(String(a.fechaPedido || a.fechaCompra)));
    const grupo = c => (ABIERTA.includes(c.estado) ? 'curso' : c.estado === 'recibido' ? 'recibidas' : c.estado === 'rechazado' ? 'rechazadas' : 'sin');
    const bodOk = c => enBodFiltro('bodCom', bodegasCompra(c)), grupoOk = c => sub.compras === 'todas' || grupo(c) === sub.compras;
    const cuenta = g => todas.filter(c => bodOk(c) && grupo(c) === g).length;
    const vis = todas.filter(c => grupoOk(c) && bodOk(c) && (!q || texto(c.que, c.proveedor, c.pide, c.categoria, c.paraQue, ...bodegasCompra(c)).includes(q)));
    let h = barraBotones(puedoHacer('compras') ? [boton('sinaut', 'Registrar compra hecha sin autorización', 'aviso')] : []);
    h += window.ExcelBD.html(cfgCompras());
    h += `<div class="filtros-barra">${window.UI.filtroDesp({ etiqueta: 'Estado', id: 'invComEstSel', aria: 'Filtrar compras', actual: sub.compras, attrs: 'data-sub-sel="compras"',
      ops: [['curso', 'En curso', cuenta('curso')], ['recibidas', 'Recibidas', cuenta('recibidas')], ['rechazadas', 'Rechazadas', cuenta('rechazadas')], ['sin', 'Sin autorizar', cuenta('sin')], ['todas', 'Todos los estados', todas.filter(bodOk).length]].map(([k, t, n]) => ({ k, t, n })) })}${chipsBodega('bodCom', todas.filter(grupoOk), bodegasCompra)}</div>`;
    return h + (vis.length ? `<div class="list">${vis.map(tarjetaCompra).join('')}</div>` : UI.vacio('carrito', 'No hay compras aquí', puedoPedirCompra() ? `Cambia el filtro o toca «${hagoCompras() ? 'Hacer' : 'Pedir'} una compra».` : 'Cambia el filtro para ver otras.'));
  }

  /* --- Proveedores --- */
  function tarjetaProv(p, st) {
    const App = A();
    return `<button type="button" class="card tarea st-${st.n ? 'disco' : 'pend'}" data-accion="verprov" data-id="${esH(p.id)}">
      <span class="card-head"><span class="card-title">${esH(p.nombre)}</span>${p.nit ? `<span class="serial-chip">${esH(p.nit)}</span>` : ''}</span>
      <span class="meta">${esH(st.n ? `${st.n} ${st.n === 1 ? 'compra' : 'compras'} · ${st.anio ? App.cop(st.anio) + ' este año' : 'nada este año'} · la última el ${App.fechaCorta(st.ultima)}` : 'Todavía sin compras')}</span>
      <span class="meta">${esH([p.contacto, p.telefono].filter(Boolean).join(' · ') || 'Sin contacto anotado')}</span>
    </button>`;
  }
  function htmlProveedores() {
    const q = $('qInventario').value.trim().toLowerCase();
    const todos = provs().map(p => ({ p, st: statsProv(p) })).sort((x, y) => y.st.anio - x.st.anio || String(x.p.nombre).localeCompare(String(y.p.nombre), 'es'));
    const vis = todos.filter(x => !q || texto(x.p.nombre, x.p.nit, x.p.contacto, x.p.telefono, x.p.correo, x.p.nota).includes(q));
    let h = gestionaProv() ? barraBotones([boton('nuevoprov', 'Agregar proveedor', 'mas', '', 'primary small')]) : '<p class="meta">Aquí ves a quién se le compra y cuánto. Los agrega y cambia quien hace las compras.</p>';
    h += `<div class="count" aria-live="polite">${vis.length === todos.length ? todos.length + (todos.length === 1 ? ' proveedor' : ' proveedores') : vis.length + ' de ' + todos.length + ' proveedores'}</div>`;
    if (!vis.length) return h + (todos.length ? UI.vacio('vacio', 'Ningún proveedor con ese nombre', 'Quita lo que escribiste en el buscador para ver todos.') + `<div class="acc-rap">${boton('quitarq', 'Quitar la búsqueda', 'x', '', 'ghost small')}</div>`
      : UI.vacio('carrito', 'Todavía no hay proveedores', gestionaProv() ? 'Toca «Agregar proveedor». También se agregan solos cuando registras una compra con un proveedor nuevo.' : 'Los agrega quien hace las compras.'));
    return h + `<div class="list">${vis.map(x => tarjetaProv(x.p, x.st)).join('')}</div>`;
  }

  /* --- Conteo --- */
  /** «Te toca contar hoy»: lo que ya toca contar según su clase ABC (A cada 30 días, B cada 90 y C cada 180), de a 10, con un botón por bodega. */
  function cuadroHoy() {
    const lista = porContarHoy();
    if (!lista.length) return '<div class="card cuadro-hoy"><b>Hoy no toca contar nada</b><span class="meta">Todo se contó dentro de su plazo: clase A cada 30 días, B cada 90 y C cada 180.</span></div>';
    const bods = hoyPorBodega(lista), hoy = bods.flatMap(([, l]) => l);
    return `<div class="card cuadro-hoy"><b>Te toca contar hoy (${hoy.length})</b><span class="meta">Primero lo que más valor mueve: clase A cada 30 días, B cada 90 y C cada 180.${lista.length > hoy.length ? ` Hay ${lista.length - hoy.length} más para los próximos días.` : ''}</span>
      <ul class="hoy-lista">${hoy.map(x => `<li><span class="abc abc-${x.clase}" title="Clase ${x.clase}">${x.clase}</span><span class="hoy-n">${esH(x.a.nombre)}<span class="meta">${esH([bodegaDe(x.a), x.a.ubicacion].filter(Boolean).join(' · '))} · ${x.u ? (x.hace <= 0 ? 'contado hoy' : `contado hace ${x.hace} días`) : 'nunca contado'}</span></span></li>`).join('')}</ul>
      <div class="acc-rap">${bods.map(([b, l]) => boton('contarhoy', `Contar en ${b} (${l.length})`, 'tarea', ` data-bod="${esH(b)}"`, 'primary small')).join('')}</div></div>`;
  }
  function htmlConteo() {
    const App = A();
    const todosAj = D().movimientos.filter(m => m.motivo === 'conteo').sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const bodsAj = m => [bodegaMov(m)].filter(Boolean), ajustes = todosAj.filter(m => enBodFiltro('bodCon', bodsAj(m)));
    let h = `<div class="note">El conteo físico compara lo que hay en los estantes con lo que dice la app. Las diferencias se ajustan con un motivo y quedan en Movimientos.</div>`;
    h += esBodega() ? barraBotones([boton('conteo', 'Empezar conteo', 'tarea', '', 'primary')]) + cuadroHoy() : '<p class="meta">El conteo lo hace la encargada de bodega.</p>';
    if (!todosAj.length) return h + UI.vacio('tarea', 'Todavía no hay ajustes por conteo', '');
    const u = todosAj[0];
    h += `<div class="card"><b>Último ajuste por conteo</b><span class="meta">${esH(`${u.por}, ${App.hace(u.fecha)}`)}</span><span class="meta">${esH(textoUltimosAjustes())}</span></div>`;
    h += `<div class="section-label">Ajustes por conteo (${ajustes.length})</div>` + chipsBodega('bodCon', todosAj, bodsAj);
    if (!ajustes.length) return h + UI.vacio('tarea', 'No hay ajustes por conteo', `No hay ajustes de la bodega de ${esH(sub.bodCon)} con ese filtro.`);
    h += `<div class="list">${ajustes.slice(0, 30).map(m => `<div class="card mov st-org">
      <div class="card-head"><div class="card-title">${esH(m.articulo)}</div><span class="mov-n t-org">${esH((num(m.cantidad) > 0 ? '+' : '') + num(m.cantidad))}</span></div>
      <span class="meta">${esH([`quedan ${num(m.saldo)}`, m.nota, `${m.por} ${App.hace(m.fecha)}`].filter(Boolean).join(' · '))}</span>${bodegaMov(m) ? `<span class="docs">${pillBod(bodegaMov(m))}</span>` : ''}</div>`).join('')}</div>`;
    return h;
  }

  /* --- Resumen y Panorama (función común con período y detalle al tocar) --- */
  const agrupar = (lista, clave, valor) => Object.entries(lista.reduce((o, x) => { const k = clave(x) || 'Sin dato'; o[k] = (o[k] || 0) + valor(x); return o; }, {})).sort((a, b) => b[1] - a[1]);
  function agruparConLista(lista, claveFn, valorFn) {
    const m = new Map();
    lista.forEach(x => {
      const k = claveFn(x) || 'Sin dato';
      let g = m.get(k);
      if (!g) { g = { etiqueta: k, valor: 0, items: [] }; m.set(k, g); }
      g.valor += valorFn(x);
      g.items.push(x);
    });
    return Array.from(m.values()).sort((a, b) => b.valor - a.valor || b.items.length - a.items.length || a.etiqueta.localeCompare(b.etiqueta, 'es'));
  }
  const fColInv = f => (window.Informes ? window.Informes.fechaCol(f) : diaLocal(f));
  const enPerInv = (f, r) => { const d = fColInv(f); return !!d && d >= r.desde && d <= r.hasta; };
  /** «hoy», «ayer» o «hace 20 días» para una fecha sin hora (2026-11-06). */
  const haceFecha = f => { const n = -A().diasHasta(f); return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`; };
  /** Una tarjeta por bodega (Resumen y Panorama): lo que vale, cuántos artículos, agotados y bajos, pedidos por entregar, compras en curso y el último conteo. */
  function tarjetasBodega() {
    const cop = A().cop, d = D();
    return `<div class="section-label">Cómo está cada bodega</div><div class="resumen-grid">${BODEGAS.map(b => {
      const arts = articulos().filter(a => bodegaDe(a) === b), valor = arts.reduce((x, a) => x + num(a.cantidad) * num(a.costo), 0);
      const ago = arts.filter(a => estadoArt(a) === 'agotado').length, baj = arts.filter(a => estadoArt(a) === 'bajo').length;
      const ped = d.solicitudes.filter(s => s.estado === 'pendiente' && bodegaSol(s) === b).length, com = d.compras.filter(c => ABIERTA.includes(c.estado) && bodegasCompra(c).includes(b)).length;
      const ult = arts.map(ultimoConteoDe).filter(Boolean).sort().pop() || '';
      return `<div class="card card-bodega clic" data-bodega="${esH(b)}" data-accion="ir" data-sec="existencias" data-subk="bodega" data-subv="${esH(b)}" role="button" tabindex="0" aria-label="Ver las existencias de la bodega de ${esH(b)}"><b>${esH(b)}</b><span class="rm-n valor">${esH(cop(valor))}</span><span class="meta">${esH(pl(arts.length, 'artículo', 'artículos'))}</span>
        <span class="meta">${esH(`${pl(ago, 'agotado', 'agotados')} · ${pl(baj, 'bajo del mínimo', 'bajos del mínimo')}`)}</span>
        <span class="meta">${esH(`${pl(ped, 'pedido por entregar', 'pedidos por entregar')} · ${pl(com, 'compra en curso', 'compras en curso')}`)}</span>
        <span class="meta">${esH('Último conteo: ' + (ult ? haceFecha(ult) : 'nunca'))}</span></div>`;
    }).join('')}</div>`;
  }
  /** Lo que vale de una compra en una bodega: si va a una sola, todo; con varias líneas, solo las de esa bodega, repartidas como en el cuadro de la compra (lo pagado según lo que valía cada una). */
  function valorCompraEn(c, bod) {
    const total = num(c.valorReal) || totalLineas(c);
    if (bod === 'todas') return total;
    const ls = lineasDe(c), movs = movsDeCompra(c), mias = ls.filter((l, i) => bodegaRealLinea(l, movs, i) === bod);
    if (!mias.length) return 0;
    if (ls.length === 1) return total;
    const suma = ls.reduce((x, l) => x + num(l.valor), 0), pagado = num(c.valorReal), factor = pagado > 0 && suma > 0 ? pagado / suma : 1;
    return mias.reduce((x, l) => x + Math.round(num(l.valor) * factor), 0);
  }
  function abrirDetalleArticulos(titulo, lista, bodTxt, archivo) {
    const App = A(), cop = App.cop;
    const ord = lista.slice().sort((a, b) => num(b.cantidad) * num(b.costo) - num(a.cantidad) * num(a.costo) || String(a.nombre).localeCompare(String(b.nombre), 'es'));
    const total = ord.reduce((s, a) => s + num(a.cantidad) * num(a.costo), 0);
    window.Detalle.abrir({
      titulo,
      sub: `Foto de hoy · ${bodTxt} · ${pl(ord.length, 'artículo', 'artículos')} · ${cop(total)}`,
      columnas: [
        { t: 'Artículo', k: 'articulo' }, { t: 'Bodega', k: 'bodega' }, { t: 'Categoría', k: 'categoria' },
        { t: 'Cantidad', k: 'cantidad', tipo: 'numero' }, { t: 'Unidad', k: 'unidad' },
        { t: 'Precio aprox.', k: 'costo', tipo: 'dinero' }, { t: 'Valor en bodega', k: 'valor', tipo: 'dinero' },
        { t: 'Estado', k: 'estado' }
      ],
      filas: ord.map(a => {
        const e = EST_ART[estadoArt(a)] || ['Bien', 's-disco', 'disco'];
        const val = num(a.cantidad) * num(a.costo);
        return {
          titulo: a.nombre,
          sub: [a.categoria, `Hay ${cantTxt(a.cantidad, a.unidad)} (${cop(a.costo)} c/u)`, a.ubicacion].filter(Boolean).join(' · '),
          valor: cop(val),
          estado: e[0], estadoClase: e[1], tono: e[2],
          sede: bodegaDe(a),
          raw: a,
          datos: { articulo: a.nombre, bodega: bodegaDe(a), categoria: a.categoria, cantidad: num(a.cantidad), unidad: a.unidad, costo: num(a.costo), valor: val, estado: e[0] }
        };
      }),
      total: { etiqueta: 'Valor total en bodega', valor: cop(total) },
      abrir: a => verArticulo(a),
      excel: { archivo }
    });
  }
  function abrirDetalleCompras(titulo, lista, bod, perTxt, bodTxt, archivo, incluirAprox, consultarFn) {
    const App = A(), cop = App.cop;
    const valFn = c => (incluirAprox && !HECHAS.includes(c.estado) ? totalLineas(c) : valorCompraEn(c, bod));
    const ord = lista.slice().sort((a, b) => String(b.fechaCompra || b.fechaPedido).localeCompare(String(a.fechaCompra || a.fechaPedido)) || valFn(b) - valFn(a));
    const total = ord.reduce((s, c) => s + valFn(c), 0);
    window.Detalle.abrir({
      titulo,
      sub: `${perTxt} · ${bodTxt} · ${pl(ord.length, 'compra', 'compras')} · ${cop(total)}`,
      columnas: [
        { t: 'Qué', k: 'que' }, { t: 'Categoría', k: 'categoria' }, { t: 'Pidió', k: 'pide' },
        { t: 'Proveedor', k: 'proveedor' }, { t: 'Fecha', k: 'fecha', tipo: 'fecha' },
        { t: 'Estado', k: 'estado' }, { t: 'Bodega', k: 'bodega' }, { t: 'Valor', k: 'valor', tipo: 'dinero' }
      ],
      filas: ord.map(c => {
        const e = estadoCompra(c) || [c.estado, 'none', 'pend'];
        const v = valFn(c), f = c.fechaCompra || c.fechaPedido || '', bods = bodegasRealesCompra(c).join(', ') || bodegasCompra(c).join(', ') || 'No va a bodega';
        return {
          titulo: c.que,
          sub: [lineasDe(c).length > 1 ? `${lineasDe(c).length} artículos` : cantTxt(c.cantidad, c.unidad), c.categoria, c.proveedor || c.proveedorSug || ''].filter(Boolean).join(' · '),
          quien: `Pidió ${c.pide || 'Sin dato'}`,
          fecha: f ? App.fechaCorta(f) : '',
          valor: cop(v),
          estado: e[0], estadoClase: e[1], tono: e[2],
          sede: bods,
          raw: c,
          datos: { que: c.que, categoria: c.categoria || '', pide: c.pide || '', proveedor: c.proveedor || c.proveedorSug || '', fecha: f, estado: e[0], bodega: bods, valor: v }
        };
      }),
      total: { etiqueta: 'Total', valor: cop(total) },
      abrir: c => verCompra(c),
      consultar: consultarFn || null,
      excel: { archivo }
    });
  }
  function abrirDetalleMovimientos(titulo, lista, perTxt, bodTxt, archivo, opts) {
    const App = A(), cop = App.cop, d = D(), o = opts || {};
    const ord = lista.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const totalVal = ord.reduce((s, m) => s + costoDe(m), 0);
    const totalUnid = ord.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    window.Detalle.abrir({
      titulo,
      sub: `${perTxt} · ${bodTxt} · ${pl(ord.length, o.unidReg ? o.unidReg[0] : 'movimiento', o.unidReg ? o.unidReg[1] : 'movimientos')} · ${o.porUnidades ? `${totalUnid} unidades (${cop(totalVal)})` : cop(totalVal)}`,
      columnas: [
        { t: 'Fecha', k: 'fecha' }, { t: 'Bodega', k: 'bodega' }, { t: 'Artículo', k: 'articulo' },
        { t: 'Categoría', k: 'categoria' }, { t: 'Motivo', k: 'motivo' }, { t: 'Cantidad', k: 'cantidad', tipo: 'numero' },
        { t: 'Valor', k: 'valor', tipo: 'dinero' }, { t: 'Persona', k: 'persona' }, { t: 'Proyecto', k: 'proyecto' }
      ],
      filas: ord.map(m => {
        const a = artPorId(m.articuloId), val = costoDe(m), cant = Math.abs(num(m.cantidad));
        const mot = textoTraslado(m) || MOTIVO_MOV[m.motivo] || m.motivo || '';
        const tono = m.tipo === 'entrada' ? 'disco' : m.tipo === 'salida' ? 'listo' : 'org';
        const pillCl = m.tipo === 'entrada' ? 's-disco' : m.tipo === 'salida' ? 's-listo' : 's-org';
        return {
          titulo: m.articulo,
          sub: [cantTxt(cant, a ? a.unidad : ''), m.proyecto, m.nota].filter(Boolean).join(' · '),
          quien: m.persona ? (m.tipo === 'salida' ? `Recibió ${m.persona}` : `De ${m.persona}`) : (m.por ? `Registró ${m.por}` : ''),
          fecha: App.fechaHora(m.fecha),
          valor: o.porUnidades ? cantTxt(cant, a ? a.unidad : 'unidades') : cop(val),
          estado: mot, estadoClase: pillCl, tono,
          sede: bodegaMov(m),
          raw: m,
          sinAbrir: !m.compraId && !m.solicitudId && !a,
          datos: { fecha: fechaLocal(m.fecha, true), bodega: bodegaMov(m), articulo: m.articulo, categoria: (a && a.categoria) || '', motivo: mot, cantidad: cant, valor: val, persona: m.persona || '', proyecto: m.proyecto || '' }
        };
      }),
      total: o.porUnidades
        ? { etiqueta: 'Total unidades', valor: `${totalUnid} (${cop(totalVal)})` }
        : { etiqueta: 'Total valor', valor: cop(totalVal) },
      abrir: m => {
        if (m.compraId) { const c = d.compras.find(x => x.id === m.compraId); if (c) { verCompra(c); return; } }
        if (m.solicitudId) { const s = d.solicitudes.find(x => x.id === m.solicitudId); if (s) { verSolicitud(s); return; } }
        const a = artPorId(m.articuloId); if (a) verArticulo(a);
      },
      consultar: o.consultar || null,
      excel: { archivo }
    });
  }
  function abrirDetalleSolicitudes(titulo, lista, perTxt, bodTxt, archivo) {
    const App = A();
    const ord = lista.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    window.Detalle.abrir({
      titulo,
      sub: `${perTxt} · ${bodTxt} · ${pl(ord.length, 'pedido', 'pedidos')}`,
      columnas: [
        { t: 'Fecha', k: 'fecha' }, { t: 'Artículo', k: 'articulo' }, { t: 'Cantidad', k: 'cantidad', tipo: 'numero' },
        { t: 'Pidió', k: 'pide' }, { t: 'Proyecto', k: 'proyecto' }, { t: 'Estado', k: 'estado' },
        { t: 'Bodega pedida', k: 'bodega' }, { t: 'Salió de', k: 'surte' }
      ],
      filas: ord.map(s => {
        const e = EST_SOL[s.estado] || [s.estado, 'none', 'pend'];
        const bod = bodegaSol(s), surte = bodegaSurteDe(s);
        return {
          titulo: s.articulo,
          sub: [cantidadSolicitud(s), s.paraQue, s.proyecto].filter(Boolean).join(' · '),
          quien: `Pidió ${s.pide || 'Sin dato'}`,
          fecha: App.fechaCorta(s.fecha),
          valor: cantidadSolicitud(s),
          estado: e[0], estadoClase: e[1], tono: e[2],
          sede: surte && surte !== bod ? `${bod} (salió de ${surte})` : bod,
          raw: s,
          datos: { fecha: fechaLocal(s.fecha, false), articulo: s.articulo, cantidad: num(s.cantidad), pide: s.pide || '', proyecto: s.proyecto || '', estado: e[0], bodega: bod, surte }
        };
      }),
      total: { etiqueta: 'Total pedidos', valor: pl(ord.length, 'pedido', 'pedidos') },
      abrir: s => verSolicitud(s),
      excel: { archivo }
    });
  }
  function abrirConsultarCon(preset) {
    if (!window.Consultar || !secciones().some(x => x[0] === 'consultar')) return;
    window.Consultar.fijar('inventario', Object.assign({ limpiar: true }, preset || {}));
    seccion = 'consultar';
    A().S.filtro.inventario = '';
    $('qInventario').value = '';
    A().pintarTodo();
  }
  function htmlResumenComun({ esPanorama }) {
    const App = A(), cop = App.cop, d = D(), Det = window.Detalle;
    detReg = Det.registro();
    const bod = sub.bodRes, bodTxt = bod === 'todas' ? 'Todas las bodegas' : `Bodega ${bod}`;
    const per = Det.rango(sub.perRes, { dia: sub.diaRes, desde: sub.desdeRes, hasta: sub.hastaRes });
    const baseCons = () => ({ per: sub.perRes, dia: sub.diaRes, desde: sub.desdeRes, hasta: sub.hastaRes, valores: { bodega: bod === 'todas' ? '' : bod } });
    const irCons = extra => {
      const b = baseCons();
      b.valores = Object.assign({}, b.valores, extra || {});
      return () => abrirConsultarCon(b);
    };
    const artsB = articulos().filter(a => bod === 'todas' || bodegaDe(a) === bod);
    const valorBodega = artsB.reduce((s, a) => s + num(a.cantidad) * num(a.costo), 0);
    const valC = c => valorCompraEn(c, bod);
    const catDe = m => (artPorId(m.articuloId) || {}).categoria || 'Sin categoría';
    const provEnt = m => {
      if (m.motivo === 'compra' && m.compraId) {
        const c = d.compras.find(x => x.id === m.compraId);
        if (c && c.proveedor) return c.proveedor;
      }
      if (m.persona) return m.persona;
      const a = artPorId(m.articuloId);
      return (a && a.proveedor) || 'Sin proveedor';
    };

    const comprasPer = d.compras.filter(c => HECHAS.includes(c.estado) && enPerInv(c.fechaCompra, per) && (bod === 'todas' || bodegasRealesCompra(c).includes(bod)));
    const comprasEstPer = d.compras.filter(c => enPerInv(c.fechaCompra || c.fechaPedido, per) && (bod === 'todas' || bodegasCompra(c).includes(bod)));
    const totalCom = comprasPer.reduce((s, c) => s + valC(c), 0);
    const sinAutPer = comprasPer.filter(c => c.estado === 'sin-autorizar').reduce((s, c) => s + valC(c), 0);

    const movsBodPer = d.movimientos.filter(m => enPerInv(m.fecha, per) && (bod === 'todas' || bodegaMov(m) === bod));
    const entradas = movsBodPer.filter(m => m.tipo === 'entrada' && m.motivo !== 'traslado');
    const salidas = movsBodPer.filter(m => m.tipo === 'salida' && m.motivo !== 'traslado');
    const totalEnt = entradas.reduce((s, m) => s + costoDe(m), 0);
    const totalSal = salidas.reduce((s, m) => s + costoDe(m), 0);
    const entUnid = entradas.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    const salUnid = salidas.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);

    // Traslados entre bodegas aparte (deduplicados por trasladoId para no contar doble salida y entrada)
    const trasUnicos = [];
    const vistosTr = new Set();
    movsBodPer.filter(m => m.motivo === 'traslado').forEach(m => {
      if (m.trasladoId) {
        if (vistosTr.has(m.trasladoId)) return;
        vistosTr.add(m.trasladoId);
        trasUnicos.push(m);
      } else if (m.tipo === 'salida' || bod !== 'todas') {
        trasUnicos.push(m);
      }
    });
    const parTraslado = m => {
      const mia = bodegaMov(m), otra = BODEGAS.includes(m.bodegaOtra) ? m.bodegaOtra : '';
      if (!mia || !otra) return 'Traslado entre bodegas';
      return m.tipo === 'salida' ? `De ${mia} a ${otra}` : `De ${otra} a ${mia}`;
    };

    const solsBod = d.solicitudes.filter(s => bod === 'todas' || bodegasSol(s).includes(bod));
    const solsPend = solsBod.filter(pedidoAbierto);
    const solsPendViejos = solsPend.filter(s => Date.now() - Date.parse(s.fecha) > 2 * 86400000);
    const solsPer = solsBod.filter(s => enPerInv(s.fecha, per));

    const opCom = (k, t, grupos, titBase, archBase, incluirAprox, lecturaEn) => ({
      k, t, lecturaEn: lecturaEn || 'de las compras',
      filas: grupos.map(g => {
        const extra = { tipo: 'compras' };
        if (k === 'categoria' && g.etiqueta && g.etiqueta !== 'Sin dato') extra.categoria = g.etiqueta;
        else if (k === 'persona' && g.etiqueta && g.etiqueta !== 'Sin dato') extra.persona = g.etiqueta;
        else if (k === 'proveedor' && g.etiqueta && g.etiqueta !== 'Sin proveedor' && g.etiqueta !== 'Sin dato') extra.proveedor = g.etiqueta;
        const tonoEst = k === 'estado' && g.items[0] ? (EST_CO[g.items[0].estado] || [])[2] : undefined;
        return {
          etiqueta: g.etiqueta, valor: g.valor, cantidad: g.items.length, tono: tonoEst,
          detId: detReg.poner(() => abrirDetalleCompras(`${titBase} · ${g.etiqueta}`, g.items, bod, per.etiqueta, bodTxt, `${archBase} ${g.etiqueta}`, incluirAprox, irCons(extra)))
        };
      }),
      barraOpts: { fmt: cop, unidad: ['compra', 'compras'], vacio: 'Sin compras en este período.' }
    });

    const opMov = (k, t, grupos, titBase, archBase, o) => {
      const op = o || {};
      return {
        k, t, lecturaEn: op.lecturaEn || 'de los movimientos',
        filas: grupos.map(g => {
          const extra = { tipo: op.consTipo || 'todo' };
          if (k === 'bodega' && BODEGAS.includes(g.etiqueta)) extra.bodega = g.etiqueta;
          else if (k === 'proyecto' && g.etiqueta && g.etiqueta !== 'Sin proyecto') extra.proyecto = g.etiqueta;
          else if (k === 'categoria' && g.etiqueta && g.etiqueta !== 'Sin categoría') extra.categoria = g.etiqueta;
          else if (k === 'persona' && g.etiqueta && g.etiqueta !== 'Sin persona') extra.persona = g.etiqueta;
          else if (k === 'proveedor' && g.etiqueta && g.etiqueta !== 'Sin proveedor') extra.proveedor = g.etiqueta;
          else if (k === 'articulo' && g.etiqueta && g.etiqueta !== 'Sin artículo') extra.articulo = g.etiqueta;
          return {
            etiqueta: g.etiqueta, valor: g.valor, cantidad: g.items.length,
            detId: detReg.poner(() => abrirDetalleMovimientos(`${titBase} · ${g.etiqueta}`, g.items, per.etiqueta, bodTxt, `${archBase} ${g.etiqueta}`, Object.assign({}, op, { consultar: irCons(extra) })))
          };
        }),
        barraOpts: { fmt: op.fmt || cop, unidad: op.unidad || ['movimiento', 'movimientos'], vacio: op.vacio || 'Sin movimientos en este período.' }
      };
    };

    const opSol = (k, t, grupos, titBase, archBase) => ({
      k, t, lecturaEn: 'de los pedidos',
      filas: grupos.map(g => ({
        etiqueta: g.etiqueta, valor: g.valor, cantidad: g.items.length,
        tono: k === 'estado' && g.items[0] ? (EST_SOL[g.items[0].estado] || [])[2] : undefined,
        detId: detReg.poner(() => abrirDetalleSolicitudes(`${titBase} · ${g.etiqueta}`, g.items, per.etiqueta, bodTxt, `${archBase} ${g.etiqueta}`))
      })),
      barraOpts: { fmt: v => pl(v, 'pedido', 'pedidos'), sinCantidad: true, unidad: ['pedido', 'pedidos'], vacio: 'Sin pedidos de material en este período.' }
    });

    if (esGerente()) {
      const kMes = sub.perRes === 'mesAnt' ? 'mesAnt' : 'mes';
      const perM = Det.rango(kMes, {});
      const artsM = articulos();
      const valorBodM = artsM.reduce((s, a) => s + num(a.cantidad) * num(a.costo), 0);
      const comprasM = d.compras.filter(c => HECHAS.includes(c.estado) && enPerInv(c.fechaCompra, perM));
      const totalComM = comprasM.reduce((s, c) => s + num(c.valorReal || c.valorAprox), 0);
      const movsM = d.movimientos.filter(m => enPerInv(m.fecha, perM));
      const salM = movsM.filter(m => m.tipo === 'salida' && m.motivo !== 'traslado');
      const totalSalM = salM.reduce((s, m) => s + costoDe(m), 0);
      const solsPendM = d.solicitudes.filter(pedidoAbierto);
      const porCat = agruparConLista(comprasM, c => c.categoria || 'Otro', c => num(c.valorReal || c.valorAprox)).slice(0, 6);
      const filasGraf = porCat.map(g => ({ etiqueta: g.etiqueta, valor: g.valor, valorTxt: cop(g.valor) }));
      let hg = puedeInforme() ? barraBotones([btnInforme()]) : '';
      hg += `<div class="section-label">Resumen del mes</div>` + Det.periodosHtml(kMes, 'data-res-per', { soloMes: true })
        + `<p class="meta res-rango">${esH(perM.etiqueta)}</p>`;
      hg += `<div class="resumen-grid">
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Valor en bodega (hoy)', valor: cop(valorBodM), metas: [pl(artsM.length, 'artículo', 'artículos')] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: `Comprado ${perM.sufijo}`, valor: cop(totalComM), metas: [pl(comprasM.length, 'compra', 'compras')] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: `Salió de bodega ${perM.sufijo}`, valor: cop(totalSalM), metas: [pl(salM.length, 'salida', 'salidas')] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Pedidos pendientes', valor: String(solsPendM.length), valorMono: false, extraHtml: App.pill(solsPendM.length ? 'En espera' : 'Al día', solsPendM.length ? 's-listo' : 's-disco', 'check') })}
      </div>`;
      hg += `<div class="section-label">Compras por categoría ${perM.sufijo}</div><div class="card">${Det.barrasHtml(filasGraf, { fmt: cop, sinCantidad: true, vacio: 'Sin compras registradas en este mes.' })}</div>`;
      return hg;
    }

    let h = barraBotones((perm() !== 'pide' ? [boton('excel', 'Descargar Excel', 'excel', '', 'primary')] : []).concat(puedeInforme() ? [btnInforme()] : []));
    if (!esPanorama) {
      const etapa = (estado, lbl, quien) => {
        const ls = d.compras.filter(c => c.estado === estado && !porCotizar(c));
        const detId = detReg.poner(() => abrirDetalleCompras(`Compras: ${lbl}`, ls, 'todas', 'En curso (hoy)', 'Todas las bodegas', `Compras ${lbl}`, true));
        return `<button type="button" class="etapa${ls.length ? ' con' : ''}" data-det="${esH(detId)}" aria-label="${esH(`Ver detalle: ${lbl}, ${pl(ls.length, 'compra', 'compras')}`)}"><span class="rm-n">${ls.length}</span><b>${esH(lbl)}</b><span class="meta">${esH(quien)}</span></button>`;
      };
      h += `<div class="section-label">Cómo van las compras</div><div class="card etapas">
        ${etapa('pedido', 'Por autorizar', 'Jefe o Coordinador de compras')}${etapa('por-gerente', 'Falta el Gerente general', 'Gerente general')}${etapa('autorizado', 'Falta comprar', nombreRol('compras'))}${etapa('comprado', 'Falta recibir', nombreRol('asistente'))}
      </div>`;
    }
    h += tarjetasBodega();
    h += `<div class="section-label">Período y bodega</div>` + Det.periodosHtml(sub.perRes, 'data-res-per', { dia: sub.diaRes, desde: sub.desdeRes, hasta: sub.hastaRes, filtrarAttr: secciones().some(x => x[0] === 'consultar') ? 'data-res-filtrar="1"' : '' })
      + `<p class="meta res-rango">${esH(per.etiqueta)}</p>`
      + chipsBodega('bodRes', articulos(), a => [bodegaDe(a)]);

    const idValBod = detReg.poner(() => abrirDetalleArticulos(`Valor en bodega (hoy)${bod === 'todas' ? '' : ' · ' + bod}`, artsB, bodTxt, `Valor bodega ${bod}`));
    const titComCard = `${esPanorama ? 'Gastado' : 'Comprado'} ${per.sufijo}`;
    const idComCard = detReg.poner(() => abrirDetalleCompras(titComCard, comprasPer, bod, per.etiqueta, bodTxt, `Compras ${per.clave}`, false, irCons({ tipo: 'compras' })));
    const titEntCard = `Entró a bodega ${per.sufijo}`;
    const idEntCard = detReg.poner(() => abrirDetalleMovimientos(titEntCard, entradas, per.etiqueta, bodTxt, `Entradas ${per.clave}`, { unidReg: ['entrada', 'entradas'], consultar: irCons({ tipo: 'entradas' }) }));
    const titSalCard = `Salió de bodega ${per.sufijo}`;
    const idSalCard = detReg.poner(() => abrirDetalleMovimientos(titSalCard, salidas, per.etiqueta, bodTxt, `Salidas ${per.clave}`, { unidReg: ['salida', 'salidas'], consultar: irCons({ tipo: 'salidas' }) }));
    const idSolPend = detReg.poner(() => abrirDetalleSolicitudes('Pedidos de material pendientes (hoy)', solsPend, 'Foto de hoy', bodTxt, 'Pedidos pendientes'));

    const desgloseBod = bod === 'todas' ? BODEGAS.map(b => `${b}: ${cop(articulos().filter(a => bodegaDe(a) === b).reduce((x, a) => x + num(a.cantidad) * num(a.costo), 0))}`).join(' · ') : '';
    if ((esJefe() || esAdminRol()) && window.Cuadre && secciones().some(x => x[0] === 'consultar')) {
      const resC = window.Cuadre.revisarInventario({ articulos: articulos(), movimientos: d.movimientos, compras: d.compras, solicitudes: d.solicitudes }, { bodega: bod === 'todas' ? '' : bod });
      h += window.Cuadre.lineaResumenHtml(resC, { alcance: bodTxt });
    }
    h += `<div class="resumen-grid">
      ${Det.tarjetaHtml({ detId: idValBod, titulo: `Valor de lo que hay en bodega (hoy)${bod === 'todas' ? '' : ' (' + bod + ')'}`, valor: cop(valorBodega), metas: [pl(artsB.length, 'artículo', 'artículos'), desgloseBod] })}
      ${Det.tarjetaHtml({ detId: idComCard, titulo: `${titComCard} (${comprasPer.length})`, valor: cop(totalCom), extraHtml: sinAutPer ? App.pill('Sin autorizar: ' + cop(sinAutPer), 's-peligro', 'aviso') : App.pill('Todo autorizado', 's-disco', 'check') })}
      ${Det.tarjetaHtml({ detId: idEntCard, titulo: titEntCard, valor: cop(totalEnt), metas: [`${pl(entradas.length, 'entrada', 'entradas')} · ${entUnid} unidades (sin traslados)`] })}
      ${Det.tarjetaHtml({ detId: idSalCard, titulo: titSalCard, valor: cop(totalSal), metas: [`${pl(salidas.length, 'salida', 'salidas')} · ${salUnid} unidades (sin traslados)`] })}
      ${Det.tarjetaHtml({ detId: idSolPend, titulo: 'Pedidos de material pendientes (hoy)', valor: String(solsPend.length), valorMono: false, extraHtml: solsPendViejos.length ? App.pill(`${solsPendViejos.length} esperan hace > 2 días`, 's-org', 'reloj') : App.pill(solsPend.length ? 'En espera' : 'Al día', solsPend.length ? 's-listo' : 's-disco', 'check') })}
    </div>`;

    const optsSal = { consTipo: 'salidas', unidReg: ['salida', 'salidas'], unidad: ['salida', 'salidas'], vacio: 'Sin salidas en este período.', lecturaEn: 'de las salidas' };
    const optsEnt = { consTipo: 'entradas', unidReg: ['entrada', 'entradas'], unidad: ['entrada', 'entradas'], vacio: 'Sin entradas en este período.', lecturaEn: 'de las entradas' };
    const optsTras = { consTipo: 'traslados', fmt: v => pl(v, 'unidad', 'unidades'), porUnidades: true, unidReg: ['traslado', 'traslados'], unidad: ['traslado', 'traslados'], vacio: 'Sin traslados entre bodegas en este período.', lecturaEn: 'de los traslados' };

    h += Det.grafica({
      id: 'inv-mov',
      titulo: `Movimiento de bodega (${per.sufijo})`,
      grupoLabel: 'Tipo',
      opcionLabel: 'Ver por',
      top: 5,
      grupos: [
        {
          k: 'salidas', t: 'Salidas',
          opciones: [
            opMov('bodega', 'Bodega', agruparConLista(salidas, m => bodegaMov(m) || 'Sin bodega', costoDe), `Salidas ${per.deSufijo}`, 'Salidas bodega', optsSal),
            opMov('proyecto', 'Proyecto', agruparConLista(salidas, m => nombreProyecto(m) || 'Sin proyecto', costoDe), `Salidas ${per.deSufijo}`, 'Salidas proyecto', optsSal),
            opMov('categoria', 'Categoría', agruparConLista(salidas, catDe, costoDe), `Salidas ${per.deSufijo}`, 'Salidas categoria', optsSal),
            opMov('persona', 'Persona que recibió', agruparConLista(salidas, m => m.persona || 'Sin persona', costoDe), `Salidas ${per.deSufijo}`, 'Salidas persona', optsSal),
            opMov('articulo', 'Artículo (unidades)', agruparConLista(salidas, m => m.articulo, m => Math.abs(num(m.cantidad))), `Más salen ${per.deSufijo}`, 'Mas salen', {
              consTipo: 'salidas', fmt: v => pl(v, 'unidad', 'unidades'), porUnidades: true, unidReg: ['salida', 'salidas'], unidad: ['salida', 'salidas'],
              vacio: 'Sin salidas en este período.', lecturaEn: 'de las unidades que salieron'
            })
          ]
        },
        {
          k: 'entradas', t: 'Entradas',
          opciones: [
            opMov('bodega', 'Bodega', agruparConLista(entradas, m => bodegaMov(m) || 'Sin bodega', costoDe), `Entradas ${per.deSufijo}`, 'Entradas bodega', optsEnt),
            opMov('categoria', 'Categoría', agruparConLista(entradas, catDe, costoDe), `Entradas ${per.deSufijo}`, 'Entradas categoria', optsEnt),
            opMov('proveedor', 'Proveedor', agruparConLista(entradas, provEnt, costoDe), `Entradas ${per.deSufijo}`, 'Entradas proveedor', optsEnt)
          ]
        },
        {
          k: 'traslados', t: 'Traslados',
          opciones: [
            opMov('ruta', 'Ruta (origen → destino)', agruparConLista(trasUnicos, parTraslado, m => Math.abs(num(m.cantidad))), `Traslados ${per.deSufijo}`, 'Traslados ruta', optsTras),
            opMov('articulo', 'Artículo', agruparConLista(trasUnicos, m => m.articulo || 'Sin artículo', m => Math.abs(num(m.cantidad))), `Traslados ${per.deSufijo}`, 'Traslados articulo', Object.assign({}, optsTras, { lecturaEn: 'de las unidades trasladadas' }))
          ]
        }
      ]
    });

    h += Det.grafica({
      id: 'inv-com',
      titulo: `Compras (${per.sufijo})`,
      opcionLabel: 'Ver por',
      top: 5,
      opciones: [
        opCom('persona', 'Persona que pidió', agruparConLista(comprasPer, c => c.pide, valC), `Compras ${per.deSufijo}`, 'Compras persona', false, 'de las compras'),
        opCom('categoria', 'Categoría', agruparConLista(comprasPer, c => c.categoria, valC), `Compras ${per.deSufijo}`, 'Compras categoria', false, 'de las compras'),
        opCom('proveedor', 'Proveedor', agruparConLista(comprasPer, c => c.proveedor || 'Sin proveedor', valC), `Compras ${per.deSufijo}`, 'Compras proveedor', false, 'de las compras'),
        opCom('estado', 'Estado', agruparConLista(comprasEstPer, c => (EST_CO[c.estado] || [c.estado])[0], c => (HECHAS.includes(c.estado) ? valC(c) : num(c.valorAprox))), `Compras ${per.deSufijo}`, 'Compras estado', true, 'del valor en compras')
      ]
    });

    h += Det.grafica({
      id: 'inv-sol',
      titulo: `Pedidos de material (${per.sufijo})`,
      opcionLabel: 'Ver por',
      top: 5,
      opciones: [
        opSol('estado', 'Estado', agruparConLista(solsPer, s => (EST_SOL[s.estado] || [s.estado])[0], () => 1), `Pedidos ${per.deSufijo}`, 'Pedidos estado'),
        opSol('persona', 'Persona', agruparConLista(solsPer, s => s.pide || 'Sin dato', () => 1), `Pedidos ${per.deSufijo}`, 'Pedidos persona')
      ]
    });
    return h;
  }
  function htmlResumen() {
    const App = A(), cop = App.cop;
    let h = '';
    if (esGerenteGeneral()) {
      // Lo que le toca al Gerente general: las compras de más del monto (ya pasadas por la Coordinadora) y las que pide la Coordinadora.
      const mias = tareas().filter(esMia);
      h += `<div class="section-label">Te toca a ti (${mias.length})</div>`;
      h += mias.length ? `<div class="list">${mias.map(tarjeta).join('')}</div>` : '<p class="meta">Nada por autorizar. Las compras de más de ' + esH(cop(App.montoGerente())) + ' y las que pida la Coordinadora te llegan aquí y al teléfono.</p>';
      h += `<div class="card"><b>Compras que decides tú</b><span class="meta">Las de más de ${esH(cop(App.montoGerente()))} (la Jefe o Coordinación las autoriza antes y te las pasa) y las que pide la Coordinadora. Si el proyecto tiene coordinador, primero debe confirmar la cotización. Para los demás destinos puedes decidir directamente y tus compras nacen autorizadas.</span>
        ${persona().real ? `<div class="row">${boton('monto', 'Cambiar el monto', 'lapiz', '', 'small')}</div>` : '<span class="meta">El monto lo cambia el Gerente general con su cuenta propia (la persona de prueba no puede).</span>'}</div>`;
    } else if (esGerente()) {
      h += `<div class="card"><b>Solo ves</b><span class="meta">Las compras las autoriza la Jefe o el Coordinador de compras y, las de más de ${esH(cop(App.montoGerente()))}, el Gerente general. Tú ves el resumen del mes; si necesitas el detalle, consúltalo con la Jefe.</span></div>`;
    }
    return h + htmlResumenComun({ esPanorama: false });
  }

  /* --- Consultar (filtros, fechas, totales calculados e historia de un artículo) --- */
  function htmlConsultar() {
    if (!window.Consultar) return '';
    const App = A(), cop = App.cop, d = D();
    const catMov = m => (artPorId(m.articuloId) || {}).categoria || 'Sin categoría';
    const provMov = m => {
      if (m.compraId) { const c = d.compras.find(x => x.id === m.compraId); if (c && c.proveedor) return c.proveedor; }
      const a = artPorId(m.articuloId);
      return (a && a.proveedor) || '';
    };
    const esCompras = st => st && st.valores && st.valores.tipo === 'compras';
    const bodDefecto = perm() === 'bodega' ? (leerMiBodega(true) || window.DEMO.sedeDe(persona())) : '';
    const listaOrdenada = arr => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b), 'es'));

    return window.Consultar.render({
      clave: 'inventario',
      titulo: 'Consultar inventario',
      cuadre: st => {
        if (!window.Cuadre) return null;
        const bod = st && st.valores && BODEGAS.includes(st.valores.bodega) ? st.valores.bodega : '';
        const res = window.Cuadre.revisarInventario({ articulos: articulos(), movimientos: d.movimientos, compras: d.compras, solicitudes: d.solicitudes }, { bodega: bod });
        return {
          res,
          alcance: bod ? `Bodega ${bod}` : 'Todas las bodegas',
          abrirProblema: p => {
            if (!p || !p.abrir) return;
            if (p.abrir.tipo === 'historia-articulo') {
              A().cerrarHoja('shDetalle');
              abrirConsultarCon({
                per: 'todo',
                valores: { bodega: p.abrir.bodega || '', articulo: p.abrir.nombre || '' },
                selId: { articulo: p.abrir.id },
                historiaToda: true
              });
            } else if (p.abrir.tipo === 'articulo') {
              const a = artPorId(p.abrir.id);
              if (a) verArticulo(a);
            } else if (p.abrir.tipo === 'compra') {
              const c = d.compras.find(x => x.id === p.abrir.id);
              if (c) verCompra(c);
            } else if (p.abrir.tipo === 'solicitud') {
              const s = d.solicitudes.find(x => x.id === p.abrir.id);
              if (s) verSolicitud(s);
            }
          }
        };
      },
      registros: st => (esCompras(st) ? d.compras.slice() : d.movimientos.filter(m => m.tipo === 'entrada' || m.tipo === 'salida')),
      fecha: r => (r.fecha != null ? r.fecha : (HECHAS.includes(r.estado) ? (r.fechaCompra || r.fechaPedido) : (r.fechaPedido || r.fechaCompra))),
      filtros: [
        {
          k: 'tipo', t: 'Tipo', tipo: 'chips', defecto: 'todo',
          opciones: [
            { k: 'todo', t: 'Todo' },
            { k: 'entradas', t: 'Entradas' },
            { k: 'salidas', t: 'Salidas' },
            { k: 'traslados', t: 'Traslados' },
            { k: 'compras', t: 'Compras' }
          ],
          coincide: (r, val) => {
            if (val === 'compras') return true;
            if (val === 'entradas') return r.tipo === 'entrada' && r.motivo !== 'traslado';
            if (val === 'salidas') return r.tipo === 'salida' && r.motivo !== 'traslado';
            if (val === 'traslados') return r.motivo === 'traslado';
            return true;
          }
        },
        {
          k: 'bodega', t: 'Bodega', tipo: 'lista', defecto: bodDefecto, todoTxt: 'Todas las bodegas',
          opciones: () => BODEGAS.map(b => ({ k: b, t: b })),
          coincide: (r, val, st) => (esCompras(st)
            ? (HECHAS.includes(r.estado) ? bodegasRealesCompra(r).includes(val) : bodegasCompra(r).includes(val))
            : bodegaMov(r) === val)
        },
        {
          k: 'proyecto', t: 'Proyecto', tipo: 'lista', todoTxt: 'Todos los proyectos',
          opciones: () => listaOrdenada(opcionesProyecto([...d.movimientos, ...d.compras, ...d.solicitudes])),
          coincide: (r, val) => nombreProyecto(r) === val
        },
        {
          k: 'categoria', t: 'Categoría', tipo: 'lista', todoTxt: 'Todas las categorías',
          opciones: () => listaOrdenada(CATEGORIAS.concat(articulos().map(a => a.categoria), d.compras.map(c => c.categoria))),
          coincide: (r, val, st) => (esCompras(st) ? String(r.categoria || '') === val : catMov(r) === val)
        },
        {
          k: 'persona', t: 'Persona', tipo: 'lista', todoTxt: 'Todas las personas',
          opciones: st => listaOrdenada(esCompras(st) ? d.compras.map(c => c.pide) : d.movimientos.map(m => m.persona)),
          coincide: (r, val, st) => (esCompras(st) ? String(r.pide || '') === val : String(r.persona || '') === val)
        },
        {
          k: 'proveedor', t: 'Proveedor', tipo: 'lista', todoTxt: 'Todos los proveedores',
          opciones: () => listaOrdenada(provs().map(p => p.nombre).concat(d.compras.map(c => c.proveedor || c.proveedorSug), articulos().map(a => a.proveedor))),
          coincide: (r, val, st) => (esCompras(st) ? normNom(r.proveedor || r.proveedorSug) === normNom(val) : normNom(provMov(r)) === normNom(val))
        },
        {
          k: 'articulo', t: 'Artículo', tipo: 'buscar', placeholder: 'Nombre o código del artículo',
          opciones: st => articulos()
            .filter(a => !st.valores.bodega || bodegaDe(a) === st.valores.bodega)
            .slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
            .map(a => ({ k: a.id, t: a.nombre, grupo: bodegaDe(a), sub: [bodegaDe(a), a.codigo].filter(Boolean).join(' · '), texto: [a.nombre, a.codigo, a.categoria].filter(Boolean).join(' ') })),
          coincide: (r, val, st) => {
            const selId = st.selId && st.selId.articulo;
            if (esCompras(st)) {
              if (selId) return r.articuloId === selId || lineasDe(r).some(l => l.articuloId === selId);
              const q = normNom(val);
              return normNom(r.que).includes(q) || lineasDe(r).some(l => {
                const a = l.articuloId ? artPorId(l.articuloId) : null;
                return normNom(l.que).includes(q) || (a && a.codigo && normCod(a.codigo).includes(normCod(val)));
              });
            }
            if (selId) return r.articuloId === selId;
            const q = normNom(val), nq = normCod(val), a = artPorId(r.articuloId);
            return normNom(r.articulo).includes(q) || (a && (normNom(a.nombre).includes(q) || (nq.length >= 2 && a.codigo && normCod(a.codigo).includes(nq))));
          }
        }
      ],
      totales: (lista, st) => {
        const bod = st.valores.bodega || '';
        const bodParam = bod || 'todas';
        if (esCompras(st)) {
          const valC = c => (HECHAS.includes(c.estado) ? valorCompraEn(c, bodParam) : totalLineas(c));
          const hechas = lista.filter(c => HECHAS.includes(c.estado));
          const recibidas = lista.filter(c => c.estado === 'recibido');
          const enCurso = lista.filter(c => ABIERTA.includes(c.estado));
          const sinAut = lista.filter(c => c.estado === 'sin-autorizar');
          const sumHechas = hechas.reduce((s, c) => s + valorCompraEn(c, bodParam), 0);
          const sumRec = recibidas.reduce((s, c) => s + valorCompraEn(c, bodParam), 0);
          const sumCurso = enCurso.reduce((s, c) => s + valC(c), 0);
          const sumSinAut = sinAut.reduce((s, c) => s + valorCompraEn(c, bodParam), 0);
          const out = [
            { t: 'Total comprado', cantidad: hechas.length, unidad: ['compra', 'compras'], valor: cop(sumHechas), nota: 'Ejecutado (compradas, recibidas y sin autorizar)', registros: hechas },
            { t: 'Recibidas', cantidad: recibidas.length, unidad: ['compra', 'compras'], valor: cop(sumRec), registros: recibidas },
            { t: 'En curso', cantidad: enCurso.length, unidad: ['compra', 'compras'], valor: cop(sumCurso), nota: 'Por autorizar, falta comprar o falta recibir', registros: enCurso }
          ];
          if (sinAut.length) out.push({ t: 'Sin autorizar', cantidad: sinAut.length, unidad: ['compra', 'compras'], valor: cop(sumSinAut), registros: sinAut });
          return out;
        }
        const entradas = lista.filter(m => m.tipo === 'entrada' && m.motivo !== 'traslado');
        const salidas = lista.filter(m => m.tipo === 'salida' && m.motivo !== 'traslado');
        const trasTodos = lista.filter(m => m.motivo === 'traslado');
        let trasVis;
        if (!bod) {
          const vistosTr = new Set();
          trasVis = [];
          trasTodos.forEach(m => {
            if (m.trasladoId) {
              if (vistosTr.has(m.trasladoId)) return;
              vistosTr.add(m.trasladoId);
              trasVis.push(m);
            } else if (m.tipo === 'salida') {
              trasVis.push(m);
            }
          });
        } else {
          trasVis = trasTodos;
        }
        const sumU = arr => arr.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
        const sumV = arr => arr.reduce((s, m) => s + Math.round(costoDe(m)), 0);
        const entU = sumU(entradas), entV = sumV(entradas);
        const salU = sumU(salidas), salV = sumV(salidas);
        const traU = sumU(trasVis), traV = sumV(trasVis);
        const todoU = entU + salU + traU, todoV = entV + salV + traV;
        let netoU = entU - salU, netoV = entV - salV, notaNeto;
        if (bod) {
          const tEnt = trasTodos.filter(m => m.tipo === 'entrada'), tSal = trasTodos.filter(m => m.tipo === 'salida');
          const tEntU = sumU(tEnt), tEntV = sumV(tEnt), tSalU = sumU(tSal), tSalV = sumV(tSal);
          netoU = (entU + tEntU) - (salU + tSalU);
          netoV = (entV + tEntV) - (salV + tSalV);
          notaNeto = `En ${bod}: entró − salió, contando traslados que llegan (+${tEntU} u.) y salen (−${tSalU} u.)`;
        } else {
          notaNeto = 'Entró − salió (los traslados entre bodegas no cambian el total de la empresa)';
        }
        const signo = v => (v > 0 ? '+' : v < 0 ? '−' : '');
        const netoValTxt = `${signo(netoV)}${cop(Math.abs(netoV))}`;
        const uTxt = n => pl(n, 'unidad', 'unidades');
        return [
          { t: 'Entró', cantidad: entradas.length, unidad: ['entrada', 'entradas'], valor: cop(entV), nota: uTxt(entU), registros: entradas },
          { t: 'Salió', cantidad: salidas.length, unidad: ['salida', 'salidas'], valor: cop(salV), nota: uTxt(salU), registros: salidas },
          { t: 'Trasladado', cantidad: trasVis.length, unidad: ['traslado', 'traslados'], valor: cop(traV), nota: uTxt(traU), registros: trasVis },
          { t: 'Todo', cantidad: entradas.length + salidas.length + trasVis.length, unidad: ['movimiento', 'movimientos'], valor: cop(todoV), nota: `${uTxt(todoU)} (Entró + Salió + Trasladado)`, registros: entradas.concat(salidas, trasVis) },
          { t: 'Neto', cantidad: null, sinCantidad: true, valor: netoValTxt, nota: `${signo(netoU)}${uTxt(Math.abs(netoU))} · ${notaNeto}`, registros: lista }
        ];
      },
      fila: (r, st) => {
        const bodParam = st.valores.bodega || 'todas';
        if (esCompras(st)) {
          const e = EST_CO[r.estado] || [r.estado, 'none', 'pend'];
          const v = HECHAS.includes(r.estado) ? valorCompraEn(r, bodParam) : totalLineas(r);
          const f = HECHAS.includes(r.estado) ? (r.fechaCompra || r.fechaPedido) : (r.fechaPedido || r.fechaCompra);
          const bods = bodegasRealesCompra(r).join(', ') || bodegasCompra(r).join(', ') || 'No va a bodega';
          return {
            titulo: r.que,
            sub: [lineasDe(r).length > 1 ? `${lineasDe(r).length} artículos` : cantTxt(r.cantidad, r.unidad), r.categoria, r.proveedor || r.proveedorSug].filter(Boolean).join(' · '),
            quien: r.pide ? `Pidió ${r.pide}` : '',
            fecha: f ? App.fechaCorta(f) : '',
            valor: cop(v),
            estado: e[0], estadoClase: e[1], tono: e[2],
            sede: bods,
            abrir: c => verCompra(c),
            datos: { fecha: f || '', tipo: 'Compra', bodega: bods, articulo: r.que, categoria: r.categoria || '', cantidad: num(r.cantidad), valor: Math.round(v), persona: r.pide || '', proyecto: r.proyecto || '', proveedor: r.proveedor || r.proveedorSug || '', estado: e[0] }
          };
        }
        const a = artPorId(r.articuloId), val = Math.round(costoDe(r)), cant = Math.abs(num(r.cantidad));
        const mot = textoTraslado(r) || MOTIVO_MOV[r.motivo] || r.motivo || '';
        const tono = r.motivo === 'traslado' ? 'org' : r.tipo === 'entrada' ? 'disco' : 'listo';
        const pillCl = r.motivo === 'traslado' ? 's-org' : r.tipo === 'entrada' ? 's-disco' : 's-listo';
        return {
          titulo: r.articulo,
          sub: [cantTxt(cant, a ? a.unidad : ''), r.proyecto, r.nota].filter(Boolean).join(' · '),
          quien: r.persona ? (r.tipo === 'salida' ? `Recibió ${r.persona}` : r.persona) : (r.por ? `Registró ${r.por}` : ''),
          fecha: App.fechaHora(r.fecha),
          valor: cop(val),
          estado: mot, estadoClase: pillCl, tono,
          sede: bodegaMov(r),
          sinAbrir: !r.compraId && !r.solicitudId && !a,
          abrir: m => {
            if (m.compraId) { const c = d.compras.find(x => x.id === m.compraId); if (c) { verCompra(c); return; } }
            if (m.solicitudId) { const s = d.solicitudes.find(x => x.id === m.solicitudId); if (s) { verSolicitud(s); return; } }
            const art = artPorId(m.articuloId); if (art) verArticulo(art);
          },
          datos: { fecha: fechaLocal(r.fecha, true), tipo: r.motivo === 'traslado' ? 'Traslado' : r.tipo === 'entrada' ? 'Entrada' : 'Salida', bodega: bodegaMov(r), articulo: r.articulo, categoria: catMov(r), cantidad: cant, valor: val, persona: r.persona || '', proyecto: r.proyecto || '', proveedor: provMov(r), estado: mot }
        };
      },
      elementoUnico: st => {
        if (st.selId && st.selId.articulo) {
          const a = artPorId(st.selId.articulo);
          return a ? { id: a.id, nombre: a.nombre } : null;
        }
        const q = String(st.valores.articulo || '').trim();
        if (!q) return null;
        const nq = normNom(q), nc = normCod(q);
        const base = articulos().filter(a => !st.valores.bodega || bodegaDe(a) === st.valores.bodega);
        const exactos = base.filter(a => normNom(a.nombre) === nq || (nc.length >= 2 && a.codigo && normCod(a.codigo) === nc));
        if (exactos.length === 1) return { id: exactos[0].id, nombre: exactos[0].nombre };
        const parciales = base.filter(a => normNom(a.nombre).includes(nq) || (nc.length >= 2 && a.codigo && normCod(a.codigo).includes(nc)));
        return parciales.length === 1 ? { id: parciales[0].id, nombre: parciales[0].nombre } : null;
      },
      historiaDe: (id, { rango, sinLimite }) => {
        const a = artPorId(id); if (!a) return null;
        const todosMovs = d.movimientos.filter(m => m.articuloId === a.id)
          .slice().sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)));
        const vis = sinLimite ? todosMovs : todosMovs.filter(m => enPerInv(m.fecha, rango));
        return {
          titulo: `Historia de ${a.nombre}`,
          sub: [bodegaDe(a), a.codigo ? 'Cód. ' + a.codigo : '', a.categoria].filter(Boolean).join(' · '),
          saldoLbl: 'Saldo actual en bodega',
          saldoTxt: `${cantTxt(a.cantidad, a.unidad)} (${cop(num(a.cantidad) * num(a.costo))})`,
          pasos: vis.map(m => {
            const cf = cantFirmada(m);
            return {
              titulo: textoTraslado(m) || MOTIVO_MOV[m.motivo] || m.tipo,
              valor: `${cf > 0 ? '+' : ''}${cf} ${a.unidad} · ${cop(costoDe(m))}`,
              fecha: App.fechaHora(m.fecha),
              quien: m.persona ? (m.tipo === 'salida' ? `Recibió ${m.persona}` : m.persona) : (m.por ? `Registró ${m.por}` : ''),
              detalle: [m.proyecto, m.nota].filter(Boolean).join(' · '),
              saldo: `Saldo: ${cantTxt(m.saldo, a.unidad)}`
            };
          })
        };
      },
      excel: {
        archivo: 'Consultar Inventario',
        hojas: (lista, st, sub) => esCompras(st) ? [window.Excel.deObjetos('Líneas de compras', 'Artículos de las compras filtradas', sub, filasExcelCompra(lista))] : [],
        columnas: st => (esCompras(st)
          ? [
              { t: 'Fecha', k: 'fecha', tipo: 'fecha' }, { t: 'Compra', k: 'articulo', ancho: 32 },
              { t: 'Categoría', k: 'categoria' }, { t: 'Bodega', k: 'bodega' }, { t: 'Estado', k: 'estado' },
              { t: 'Pidió', k: 'persona' }, { t: 'Proveedor', k: 'proveedor' },
              { t: 'Cantidad', k: 'cantidad', tipo: 'numero' }, { t: 'Valor', k: 'valor', tipo: 'dinero' }
            ]
          : [
              { t: 'Fecha', k: 'fecha' }, { t: 'Tipo', k: 'tipo' }, { t: 'Bodega', k: 'bodega' },
              { t: 'Artículo', k: 'articulo', ancho: 30 }, { t: 'Categoría', k: 'categoria' },
              { t: 'Motivo', k: 'estado' }, { t: 'Persona', k: 'persona' }, { t: 'Proyecto', k: 'proyecto' },
              { t: 'Cantidad', k: 'cantidad', tipo: 'numero' }, { t: 'Valor', k: 'valor', tipo: 'dinero' }
            ])
      }
    });
  }

  /* --- Panorama de la Jefe: lo urgente + el mismo resumen detallado --- */
  function htmlPanorama() {
    const App = A(), cop = App.cop, d = D();
    const ir = (sec, subk, subv, filtro) => ` data-accion="ir" data-sec="${sec}" data-subk="${subk || ''}" data-subv="${subv || ''}" data-filtro="${filtro || ''}"`;
    const item = (tono, icono, titulo, detalle, datos) => `<button type="button" class="card tarea st-${tono}"${datos}><div class="tarea-cab"><span class="ico t-${tono}" aria-hidden="true">${window.ico(icono)}</span><div class="tarea-t"><b>${esH(titulo)}</b><span class="meta">${esH(detalle)}</span></div></div></button>`;
    const suma = l => l.reduce((x, c) => x + num(c.valorAprox), 0);
    const ago = articulos().filter(a => estadoArt(a) === 'agotado'), baj = articulos().filter(a => estadoArt(a) === 'bajo');
    const porDecidir = d.compras.filter(esPorAutorizar);
    const pedJefe = porDecidir.filter(c => autorizadorDe(c) === 'coordina'), esperaG = porDecidir.filter(c => autorizadorDe(c) === 'gerente');
    const falta = d.compras.filter(c => c.estado === 'autorizado'), llegar = d.compras.filter(c => c.estado === 'comprado');
    const sinAut = d.compras.filter(c => c.estado === 'sin-autorizar' && !c.revisada), demas = d.compras.filter(c => sobrecosto(c));
    const viejos = d.solicitudes.filter(s => s.estado === 'pendiente' && Date.now() - Date.parse(s.fecha) > 2 * 86400000);
    const nom = l => l.slice(0, 3).map(x => x.nombre || x.que || x.articulo).join(', ') + (l.length > 3 ? '…' : '');
    const u = [];
    if (ago.length) u.push(item('peligro', 'aviso', `${ago.length} ${ago.length === 1 ? 'artículo agotado' : 'artículos agotados'}`, nom(ago), ir('existencias', '', '', 'agotado')));
    if (pedJefe.length) u.push(item('org', 'carrito', `${pedJefe.length} ${pedJefe.length === 1 ? 'compra espera autorización' : 'compras esperan autorización'}`, `${cop(suma(pedJefe))} en total`, ir('compras', 'compras', 'curso')));
    if (sinAut.length) u.push(item('peligro', 'aviso', `${sinAut.length} ${sinAut.length === 1 ? 'compra hecha sin autorización' : 'compras hechas sin autorización'}`, `${cop(sinAut.reduce((x, c) => x + num(c.valorReal || c.valorAprox), 0))}: habla con quien compró y márcala revisada`, ir('compras', 'compras', 'sin')));
    if (demas.length) u.push(item('peligro', 'aviso', `${demas.length} ${demas.length === 1 ? 'compra pagada con más de lo autorizado' : 'compras pagadas con más de lo autorizado'}`, demas.slice(0, 3).map(c => `${c.que} (+${sobrecosto(c).pct} %)`).join(', '), ir('compras', 'compras', 'todas')));
    if (esperaG.length) u.push(item('org', 'persona', `${esperaG.length} ${esperaG.length === 1 ? 'compra espera al Gerente general' : 'compras esperan al Gerente general'}`, `${cop(suma(esperaG))} en total`, ir('compras', 'compras', 'curso')));
    if (viejos.length) u.push(item('org', 'entrega', `${viejos.length} ${viejos.length === 1 ? 'pedido de material espera' : 'pedidos de material esperan'} hace más de 2 días`, nom(viejos), ir('solicitudes', 'solicitudes', 'pendiente')));
    if (baj.length) u.push(item('org', 'caja', `${baj.length} ${baj.length === 1 ? 'artículo bajo del mínimo' : 'artículos bajos del mínimo'}`, nom(baj), ir('existencias', '', '', 'bajo')));
    if (falta.length) u.push(item('listo', 'carrito', `${falta.length} ${falta.length === 1 ? 'compra falta comprarla' : 'compras faltan por comprar'}`, `${cop(suma(falta))} autorizados`, ir('compras', 'compras', 'curso')));
    if (llegar.length) u.push(item('listo', 'caja', `${llegar.length} ${llegar.length === 1 ? 'compra falta recibirla' : 'compras faltan por recibir'}`, nom(llegar), ir('compras', 'compras', 'curso')));
    const urg = `<div class="section-label">Lo urgente</div>` + (u.length ? `<div class="list">${u.join('')}</div>` : UI.vacio('checkCirculo', 'Todo en orden', 'No hay nada urgente en el inventario.'));
    return urg + htmlResumenComun({ esPanorama: true });
  }
  /** El Gerente general fija desde cuánto autoriza él (además de lo que pide la Coordinadora). Solo con cuenta propia: las reglas no dejan a la persona de prueba. */
  function cambiarMonto() {
    abrirAccion({
      titulo: 'Desde cuánto autorizas tú', sub: `Hoy: ${A().cop(A().montoGerente())}. Las compras de MÁS de ese valor pasan por la Jefe o Coordinación y después por ti. Lo que pide la Coordinadora lo decides siempre.`,
      campos: campoNum('acMonto', 'Monto (pesos)', A().montoGerente(), 0, 1000000000, 'Sin puntos ni comas. Con 0, decides todas las compras.'),
      primario: 'Guardar el monto', icono: 'check', listo: 'Listo: monto guardado. Vale desde la próxima compra que autorice la Jefe o Coordinación.',
      ops: () => {
        const n = entero('acMonto');
        if (!(n >= 0 && n <= 1000000000)) return fallar('Escribe un monto entero en pesos, sin puntos ni comas.', 'acMonto');
        return [['set', 'ajustesApp', 'compras', { montoGerente: n }]];
      }
    });
  }

  /* ---------- Proyectos ---------- */
  const puedeEditarProyecto = () => ['jefe', 'admin'].includes(persona()?.rol);
  const estadosProyecto = { activo: ['Activo', 's-listo'], campo: ['En campo', 's-disco'], cerrado: ['Cerrado', 's-pend'] };
  const estadoProyecto = p => A().pill(...estadosProyecto[p.estado]);
  // La misma valoración del Resumen y el kárdex. En movimientos viejos se usa el costo actual.
  const costoDe = m => m.valor == null ? Math.abs(num(m.cantidad)) * num((artPorId(m.articuloId) || {}).costo) : num(m.valor);
  function balanceProyecto(p) {
    const deEste = r => r.proyectoId === p.codigo;
    const pedidos = D().solicitudes.filter(deEste), compras = D().compras.filter(deEste);
    const salidas = D().movimientos.filter(m => deEste(m) && m.tipo === 'salida' && m.motivo !== 'traslado');
    const pagado = compras.filter(c => HECHAS.includes(c.estado)).reduce((s, c) => s + num(c.valorReal), 0);
    const autorizado = compras.filter(c => c.estado === 'autorizado').reduce((s, c) => s + num(c.valorAprox), 0);
    const entregado = salidas.reduce((s, m) => s + costoDe(m), 0);
    const gasto = pagado + autorizado + entregado;
    const pendientes = pedidos.filter(pedidoAbierto).map(s => 'Entregar · ' + s.articulo)
      .concat(compras.filter(c => ABIERTA.includes(c.estado) || (c.estado === 'sin-autorizar' && !c.revisada))
        .map(c => estadoCompra(c)[0] + ' · ' + c.que));
    return { pedidos, compras, salidas, pagado, autorizado, entregado, gasto, pendientes };
  }
  function presupuestoProyecto(p, b) {
    const { cop, pill } = A(), limite = p.presupuesto;
    if (!limite) return `<strong>${cop(b.gasto)}</strong> <span class="meta">Sin presupuesto</span>`;
    const pct = Math.floor(1000 * b.gasto / limite) / 10;
    const aviso = pct >= 100 ? pill('Alcanzaste el 100 %', 's-peligro', 'aviso') : pct >= 80 ? pill('Alcanzaste el 80 %', 's-org', 'aviso') : '';
    return `<div class="proy-linea"><span><strong>${cop(b.gasto)}</strong> de ${cop(limite)}</span><b>${String(pct).replace('.', ',')} %</b></div>
      <div class="proy-barra" aria-hidden="true"><span class="${pct >= 100 ? 'proy-rojo' : pct >= 80 ? 'proy-ambar' : ''}" style="width:${Math.min(100, pct)}%"></span></div>
      ${aviso}`;
  }
  function htmlProyectos(resumen = false) {
    const orden = { campo: 0, activo: 1, cerrado: 2 };
    const q = resumen ? '' : sinTildes($('qInventario').value);
    const lista = proyectos().filter(p => sinTildes([rotulo(p), p.coordinadorNombre, p.coordinadorCorreo].join(' ')).includes(q))
      .sort((a, b) => orden[a.estado] - orden[b.estado] || a.codigo.localeCompare(b.codigo, 'es'));
    const cab = `<div class="proy-linea"><strong>Proyectos (${lista.length})</strong>${puedeEditarProyecto() ? boton('nuevoproy', 'Nuevo proyecto', 'mas', '', 'primary') : ''}</div>`;
    if (!lista.length) return cab + UI.vacio('archivo', q ? 'Ningún proyecto coincide' : 'Aún no hay proyectos', q ? 'Busca por código, nombre o coordinador.' : 'Aquí verás el gasto de cada proyecto.');
    return cab + lista.map(p => {
      const b = balanceProyecto(p);
      return `<button type="button" class="card clic proy-tarjeta" data-accion="verproy" data-id="${esH(p.codigo)}">
        <span class="proy-linea"><b>${esH(rotulo(p))}</b>${estadoProyecto(p)}</span>
        <span class="meta">${esH([p.coordinadorNombre || 'Sin coordinador', p.sede].filter(Boolean).join(' · '))}</span>
        <span class="meta">Gasto vs presupuesto</span>${presupuestoProyecto(p, b)}
        ${b.autorizado ? `<span class="meta">Incluye ${A().cop(b.autorizado)} autorizados sin pagar</span>` : ''}
      </button>`;
    }).join('');
  }
  function verProyecto(p) {
    const b = balanceProyecto(p), { cop, fechaCorta } = A();
    const bloque = (titulo, filas, vacio) => `<details class="proy-bloque plegable"><summary>${esH(titulo)} (${filas.length})</summary>
      ${filas.length ? filas.map(f => `<div>${esH(f)}</div>`).join('') : `<p class="meta">${esH(vacio)}</p>`}</details>`;
    const ordenar = (a, b) => String(b.fecha || b.fechaPedido || b.fechaCompra).localeCompare(String(a.fecha || a.fechaPedido || a.fechaCompra));
    const compra = c => {
      const pago = HECHAS.includes(c.estado) ? cop(c.valorReal) + ' pagados'
        : cop(c.valorAprox) + (c.estado === 'autorizado' ? ' autorizados sin pagar' : ' solicitados, fuera del gasto');
      return `${fechaCorta(c.fechaCompra || c.fechaPedido)} · ${c.que} · ${pago} · ${estadoCompra(c)[0]}`;
    };
    abrirAccion({ titulo: rotulo(p), sub: [p.sede, p.cliente].filter(Boolean).join(' · '),
      campos: `<div class="proy-ficha"><div class="proy-linea">${estadoProyecto(p)}<span>${esH(fechaCorta(p.inicio))} al ${esH(fechaCorta(p.fin))}</span></div>
        <div>${esH(p.coordinadorNombre || 'Sin coordinador')}<span class="meta">${esH(window.Retiros?.email(p.coordinadorCorreo) || p.coordinadorCorreo)}</span></div>
        <div class="section-label">Gasto vs presupuesto</div>${presupuestoProyecto(p, b)}
        <dl class="datos"><dt>Pagado</dt><dd>${cop(b.pagado)}</dd><dt>Autorizado sin pagar</dt><dd>${cop(b.autorizado)}</dd><dt>Salidas de bodega</dt><dd>${cop(b.entregado)}</dd></dl>
        ${puedeEditarProyecto() ? `<div class="row">${boton('editarproy', 'Editar', '', ` data-id="${p.codigo}"`, 'primary')}
          ${p.estado !== 'cerrado' ? boton('cerrarproy', 'Cerrar proyecto', '', ` data-id="${p.codigo}"`, 'ghost') : ''}</div>` : ''}
        ${bloque('Pendientes', b.pendientes, 'Todo está al día.')}
        ${bloque('Pedido', b.pedidos.sort(ordenar).map(s => `${fechaCorta(s.fecha)} · ${s.cantidad} × ${s.articulo} · ${s.pide} · ${s.paraQue} · ${EST_SOL[s.estado][0]}`), 'Sin pedidos de material.')}
        ${bloque('Comprado', b.compras.sort(ordenar).map(compra), 'Sin compras.')}
        ${bloque('Entregado', b.salidas.sort(ordenar).map(m => `${fechaCorta(m.fecha)} · ${m.cantidad} × ${m.articulo} · ${m.persona || MOTIVO_MOV[m.motivo]} · ${cop(costoDe(m))}`), 'Sin salidas de bodega.')}
        ${bloque('Historial', p.historial.slice().reverse().map(x => `${fechaCorta(x.fecha)} · ${x.texto} · ${x.por}`), 'Sin cambios.')}</div>` });
  }
  function guardarProyecto(p, cambios, textoPaso) {
    const paso = { fecha: ahora(), por: persona().nombre, texto: textoPaso };
    return [p ? 'update' : 'set', 'proyectos', cambios.codigo || p.codigo,
      { ...cambios, ...(!p && { por: paso.por, en: paso.fecha }), historial: [...(p ? p.historial : []), paso] }];
  }
  async function cerrarProyecto(p) {
    if (!puedeEditarProyecto() || p.estado === 'cerrado' || guardando) return;
    if (!await A().confirmar('¿Cerrar el proyecto?', `${rotulo(p)} dejará de aparecer en los pedidos y actas nuevos. Conservarás su historial.`, 'Cerrar proyecto')) return;
    if (!puedeEditarProyecto() || guardando) return;
    if (porCodigo(p.codigo)?.historial.length !== p.historial.length) return fallar('El proyecto cambió. Vuelve a abrirlo para revisarlo.');
    guardando = true;
    try {
      await window.nube.lote([guardarProyecto(p, { estado: 'cerrado' }, 'Cerró el proyecto')]);
      A().cerrarHoja('shAccion');
      A().toast('Proyecto cerrado.');
    } catch (e) { fallar(window.nube.explicar(e)); }
    finally { guardando = false; }
  }
  function editarProyecto(p) {
    if (!puedeEditarProyecto()) return;
    const perfiles = new Map();
    const agregar = x => { if (x.correo && x.nombre && x.activo !== false) perfiles.set(x.correo, x.nombre); };
    proyectos().forEach(x => agregar({ correo: x.coordinadorCorreo, nombre: x.coordinadorNombre }));
    (persona().prueba ? window.DEMO.PERSONAS : D().usuarios).filter(x =>
      (x.permisos?.inventario || window.DEMO.rolDe(x.rol)?.permisos.inventario) === 'proyecto').forEach(agregar);
    const opciones = Array.from(perfiles, ([k, t]) => ({ k, t: window.Retiros?.email(k) || (t + ' · ' + k) })).sort((a, b) => a.t.localeCompare(b.t, 'es'));
    const fecha = (id, label, f) => `<div class="field"><label for="${id}">${label}</label><input type="date" id="${id}" value="${esH(f)}"></div>`;
    abrirAccion({ titulo: p ? 'Editar proyecto' : 'Nuevo proyecto', sub: p ? rotulo(p) : 'El código queda fijo cuando guardas.',
      campos: (p ? '' : campoTxt('prCodigo', 'Código', '', 'Ej. RIO-01', 12)) +
        campoTxt('prNombre', 'Nombre', p?.nombre, 'Nombre del proyecto', 80) +
        UI.selectDesp({ id: 'prCoord', etiqueta: 'Coordinador', actual: p?.coordinadorCorreo || '', ops: [{ k: '', t: 'Sin coordinador' }, ...opciones], clase: 'field' }) +
        `<div class="fields cols">${campoSel('prSede', 'Sede', [['', 'Sin sede'], ...BODEGAS.map(b => [b, b])], p?.sede || '')}
        ${campoSel('prEstado', 'Estado', Object.entries(estadosProyecto).filter(([k]) => k !== 'cerrado' || p?.estado === k).map(([k, v]) => [k, v[0]]), p?.estado || 'activo')}</div>
        <div class="fields cols">${fecha('prInicio', 'Inicio', p?.inicio || A().hoyISO())}${fecha('prFin', 'Fin', p?.fin || '')}</div>` +
        campoNum('prPresupuesto', 'Presupuesto en pesos', p?.presupuesto || '', 0, null, 'Déjalo vacío o en 0 si no hay presupuesto.') +
        campoTxt('prCliente', 'Cliente (opcional)', p?.cliente, '', 80),
      primario: 'Guardar proyecto', listo: 'Proyecto guardado.', ops: () => {
        if (!puedeEditarProyecto()) return false;
        const codigo = p ? p.codigo : valor('prCodigo').toUpperCase(), nombre = valor('prNombre');
        const inicio = valor('prInicio'), fin = valor('prFin'), presupuesto = valor('prPresupuesto') ? entero('prPresupuesto') : 0;
        if (!/^[A-Z0-9-]{3,12}$/.test(codigo)) return fallar('Usa de 3 a 12 letras, números o guiones.', 'prCodigo');
        if (!p && porCodigo(codigo)) return fallar('Ya existe un proyecto con ese código. Usa otro.', 'prCodigo');
        if (p && porCodigo(codigo)?.historial.length !== p.historial.length) return fallar('El proyecto cambió. Vuelve a abrirlo para editar.');
        if (nombre.length < 3) return fallar('Escribe un nombre de al menos 3 caracteres.', 'prNombre');
        if (!inicio) return fallar('Escoge la fecha de inicio.', 'prInicio');
        if (!fin || fin < inicio) return fallar('Escoge una fecha de fin igual o posterior al inicio.', 'prFin');
        if (!Number.isSafeInteger(presupuesto) || presupuesto < 0) return fallar('Escribe el presupuesto en pesos enteros, desde 0.', 'prPresupuesto');
        const correo = valor('prCoord');
        const cambios = { codigo, nombre, inicio, fin, presupuesto, estado: valor('prEstado'), sede: valor('prSede'),
          cliente: valor('prCliente'), coordinadorCorreo: correo, coordinadorNombre: perfiles.get(correo) || '' };
        return [guardarProyecto(p, cambios, p ? 'Editó el proyecto' : 'Creó el proyecto')];
      } });
    if (!p) $('prCodigo').addEventListener('input', () => { $('acErr').hidden = true; });
  }

  /* ---------- hoja de acción ---------- */
  const campoNum = (id, lbl, v, min, max, ayuda) => `<div class="field"><label for="${id}">${lbl}</label><input id="${id}" type="number" inputmode="numeric" min="${min}"${max != null ? ` max="${max}"` : ''} step="1" value="${esH(v)}">${ayuda ? `<span class="meta" id="${id}Ay">${esH(ayuda)}</span>` : ''}</div>`;
  const campoTxt = (id, lbl, v, ph, max) => `<div class="field"><label for="${id}">${lbl}</label><input id="${id}" type="text" maxlength="${max || 120}" autocomplete="off" value="${esH(v || '')}" placeholder="${esH(ph || '')}"></div>`;
  /** Campo de proveedor con lista para escoger (y escribir uno nuevo). Cada campo trae su propia lista con los proveedores que hay. */
  const campoProv = (id, lbl, v, ph, max, ayuda) => `<div class="field"><label for="${id}">${lbl}</label><input id="${id}" type="text" maxlength="${max || 80}" autocomplete="off" list="${id}Lista" value="${esH(v || '')}" placeholder="${esH(ph || '')}"><datalist id="${id}Lista">${provs().map(x => `<option value="${esH(x.nombre)}">${esH(x.nit || '')}</option>`).join('')}</datalist>${ayuda ? `<span class="meta" id="${id}Ay">${esH(ayuda)}</span>` : ''}</div>`;
  const campoSel = (id, lbl, ops, v) => `<div class="field"><label for="${id}">${lbl}</label><select id="${id}">${ops.map(([val, txt]) => `<option value="${esH(val)}"${val === v ? ' selected' : ''}>${esH(txt)}</option>`).join('')}</select></div>`;
  /** La lista de artículos al pedir una compra: primero «Artículo nuevo» (todavía no está en la bodega) y después los de la bodega. */
  const NUEVO_ART = '__nuevo';
  const opsArtCompra = (bod = valor('f3BodCompra')) => [[NUEVO_ART, 'Artículo nuevo (todavía no está en la bodega)']].concat(opsArt('').sort(([x], [y]) => Number(bodegaDe(artPorId(y)) === bod) - Number(bodegaDe(artPorId(x)) === bod)));
  const opsArt = vacio => (vacio ? [['', vacio]] : []).concat(articulos().slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre))).map(a => [a.id, `${a.nombre} · ${bodegaDe(a)} (${textoHay(a)})`]));
  /** Artículos de UNA bodega para escoger (entradas y salidas: primero se escoge la bodega). */
  const opsArtBod = bod => articulos().filter(a => bodegaDe(a) === bod).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre))).map(a => [a.id, `${a.nombre} (${textoHay(a)})`]);
  function abrirAccion(o) {
    accion = o;
    $('acCampos').oninput = null; $('acCampos').onchange = null;
    $('acT').textContent = o.titulo; $('acSub').textContent = o.sub || '';
    $('acCampos').innerHTML = o.campos || '';
    // Las tablas anchas (compras, kárdex) se mueven de lado con el dedo en vez de ensanchar la hoja.
    $('acCampos').querySelectorAll('table').forEach(t => { if (!t.parentElement.classList.contains('tabla-scroll')) { const w = document.createElement('div'); w.className = 'tabla-scroll'; t.replaceWith(w); w.appendChild(t); } });
    window.llenarIconos($('acCampos'));
    const pri = $('acPrimario'); pri.hidden = !o.primario;
    actualizarPrimario();
    pri.innerHTML = o.primario ? (o.icono ? window.ico(o.icono) : '') + esH(o.primario) : '';
    const sec = $('acSecundario'); sec.hidden = !o.secundario; sec.textContent = o.secundario || '';
    $('acCerrar').textContent = o.primario ? 'Cancelar' : 'Cerrar';
    $('acErr').hidden = true;
    A().abrirHoja('shAccion');
    // Solo las hojas con formulario (las que tienen botón de guardar) preguntan «¿Salir sin guardar?»; las de solo ver (detalle del artículo, kárdex) se cierran sin preguntar.
    if (o.primario) A().vigilar('shAccion', () => $('acForm'), () => JSON.stringify([cotizaciones.length, extrasN, fotoFactura.length]));
    else A().vigilar('shAccion', () => null);
    const sh = $('shAccion').querySelector('.sheet'); if (sh) sh.scrollTop = 0;
  }
  const valor = id => ($(id) ? $(id).value.trim() : '');
  const entero = id => { const v = valor(id); return /^-?\d+$/.test(v) ? Number(v) : NaN; };
  function actualizarPrimario() {
    $('acPrimario').disabled = guardando || preparando > 0 || !!accion?.bloqueo?.();
  }
  function fallar(msg, id) { const e = $('acErr'); e.textContent = msg; e.hidden = false; window.UI.marcarInvalido(id ? $(id) : null, 'acErr'); if (id && $(id)) $(id).focus(); return false; }
  /** Aviso en la campana de un rol; después de guardar también va al teléfono de quien tenga ese rol. No se avisa a uno mismo. */
  function avisarProyecto(c, titulo, texto) {
    const paraCorreo = responsable(c);
    if (!paraCorreo) return null;
    const aviso = { paraCorreo, titulo, texto: recorta(c.proyectoId + ' · ' + texto, 780) };
    pushPendientes.push(aviso);
    return ['set', 'avisos', window.nube.idNuevo('av'), { ...aviso, en: ahora(), modulo: 'inventario', leido: {}, deUid: window.nube.uid() }];
  }
  function aviso(para, titulo, txt, aOtros, sede) {
    if (para === 'coordproyecto') return null; // jamás enviar a todos los proyectos
    if (!para || (!aOtros && persona() && para === persona().rol)) return null;
    const s = BODEGAS.includes(sede) ? sede : '';
    pushPendientes.push(s ? { para, titulo, texto: txt, sede: s } : { para, titulo, texto: txt });
    const doc = { para, titulo, texto: txt, en: ahora(), modulo: 'inventario', leido: {}, deUid: window.nube.uid() };
    if (s) doc.sede = s;
    return ['set', 'avisos', window.nube.idNuevo('av'), doc];
  }
  const RE_CORREO_COLA = /^[^@ ]+@[^@ ]+\.[^@ ]+$/;
  const RE_ENLACE_COLA = /^#\/inventario\/(compras|pedidos)\/[A-Za-z0-9_-]{2,80}$/;
  const correoDeQuienPidio = reg => {
    const c = String(reg && reg.pideCorreo || '').trim().toLowerCase();
    if (RE_CORREO_COLA.test(c)) return c;
    const nom = String(reg && reg.pide || '').trim();
    const p = nom && (window.DEMO.PERSONAS || []).find(x => x.nombre === nom);
    return p && RE_CORREO_COLA.test(p.correo) ? p.correo.toLowerCase() : '';
  };
  const filasCompraCorreo = ls => (Array.isArray(ls) ? ls : []).slice(0, LIMITE_LINEAS).map(l => ({
    articulo: recorta(l.que || '', 120),
    cantidad: cantTxt(cantLinea(l), l.unidad),
    valor: Math.max(0, Math.round(num(l.valor)))
  }));
  const filasPedidoCorreo = (s, ls) => (Array.isArray(ls) ? ls : lineasSolicitud(s)).slice(0, LIMITE_LINEAS).map(l => {
    const cant = cantLinea(l), ent = Math.max(0, num(l.entregado));
    return {
      articulo: recorta(l.articulo || '', 120),
      cantidad: ent > 0 && ent < cant
        ? `${cantTxt(ent, l.unidad)} de ${cant}`
        : cantTxt(ent > 0 ? ent : cant, l.unidad),
      valor: 0
    };
  });
  /** Encola un correo en la colección «correos» (en el mismo lote que la transición), cumpliendo creaCorreo() de firestore.rules. */
  function correoCola({ tipo, paraCorreo, asunto, resumen, filas, total, proyecto, enlace }) {
    const dest = String(paraCorreo || '').trim().toLowerCase();
    const destOk = dest.length >= 3 && dest.length <= 100 && (dest === 'rol:compras' || dest === 'rol:coordcompras' || dest === 'rol:gerente-general' || RE_CORREO_COLA.test(dest));
    const link = String(enlace || '').trim();
    if (!destOk || !RE_ENLACE_COLA.test(link) || link.length < 10 || link.length > 120) return null;
    const asu = recorta(String(asunto || 'Aviso de Control').trim(), 180);
    const res = recorta(String(resumen || asu).trim(), 500);
    if (!Number.isFinite(total) || total < 0 || total > Number.MAX_SAFE_INTEGER || typeof proyecto !== 'string' || proyecto.length > 120) return null;
    const por = recorta(String((persona() && (persona().nombre || persona().correo)) || 'Usuario').trim(), 80);
    if (asu.length < 3 || !res.length || !por.length) return null;
    return ['set', 'correos', window.nube.idNuevo('cr'), {
      tipo,
      paraCorreo: dest,
      asunto: asu,
      resumen: res,
      filas: (Array.isArray(filas) ? filas : []).slice(0, LIMITE_LINEAS),
      total,
      proyecto,
      enlace: link,
      estado: 'pendiente',
      en: ahora(),
      por
    }];
  }
  function correoCompra(c, tipo) {
    const decision = tipo === 'compra-gerente-decidio';
    const op = correoCola({ tipo, paraCorreo: decision ? 'rol:gerente-general' : 'rol:compras',
      asunto: 'Compra · ' + c.que, resumen: c.estado, filas: filasCompraCorreo(lineasDe(c)),
      total: c.valorAprox, proyecto: c.proyecto || '', enlace: '#/inventario/compras/' + c.id });
    if (decision && op) Object.assign(op[3], { por: window.nube.correo(), en: c.historial.at(-1).fecha });
    return op;
  }
  function avisoJefe(c) {
    return autorizadorDe(c) === 'coordina' && c.pideRol !== 'jefe'
      ? aviso('jefe', 'Compra por autorizar', c.que + ' · ' + A().cop(c.valorAprox)) : null;
  }
  /** Cambia la cantidad de un artículo y deja su movimiento en la misma escritura: el artículo apunta a su movimiento (ultimoMov) y las reglas lo comprueban. */
  /* Kárdex con plata: cada movimiento guarda a cuánto salió o entró cada unidad (costoUnit), cuánto vale el movimiento (valor)
     y cuánto vale lo que quedó (valorSaldo, al costo promedio de ese momento). El costo del artículo es el promedio ponderado:
     cuando llega una compra se recalcula con lo que había y lo que entra. Salidas, traslados y ajustes usan el costo vigente. */
  const promedio = (hay, costoHay, n, costoN) => (hay + n > 0 ? Math.round((hay * costoHay + n * costoN) / (hay + n)) : Math.round(costoN));
  const conPlata = o => {
    if (o.costoUnit == null) return o;
    const r = Object.assign({}, o, { valor: Math.round(Math.abs(num(o.cantidad)) * num(o.costoUnit)), valorSaldo: Math.round(num(o.saldo) * num(o.costoProm == null ? o.costoUnit : o.costoProm)) });
    delete r.costoProm;
    return r;
  };
  /** `o.costoUnit`: a cuánto entra o sale cada unidad (si no, al costo del artículo). `o.costoNuevo`: el nuevo costo promedio del artículo (solo cuando entra algo con otro precio).
      `mover()` pone `bodega` sola (la del artículo). Quien llama a `movimiento()` directo debe pasar `bodega` (la bodega cuya cantidad cambió): aquí no se inventa ninguna. */
  const mover = (a, delta, o, id = window.nube.idNuevo('mo')) => {
    const cu = o.costoUnit == null ? num(a.costo) : num(o.costoUnit), prom = o.costoNuevo == null ? num(a.costo) : num(o.costoNuevo);
    verArt(a);
    const resto = Object.assign({}, o, { costoUnit: cu, costoProm: prom, bodega: bodegaDe(a) }); delete resto.costoNuevo;   // el movimiento queda en la bodega de ese artículo
    const datos = { cantidad: window.nube.incremento(delta), ultimoMov: id };
    if (o.costoNuevo != null) datos.costo = prom;
    return [['update', 'articulos', a.id, datos], movimiento(resto, id)];
  };
  const movimiento = (o, id) => ['set', 'movimientos', id || window.nube.idNuevo('mo'), Object.assign({ persona: '', proyecto: '', nota: '', compraId: '', solicitudId: '', por: persona().nombre, porRol: persona().rol, fecha: ahora() }, conPlata(o))];
  const historial = c => (Array.isArray(c.historial) ? c.historial : []).filter(h => h && typeof h === 'object');
  const paso = (c, txt) => historial(c).concat([{ fecha: ahora(), texto: txt, por: persona().nombre }]);

  /** «Hay» o «No hay» de un artículo: lo único que ve quien solo pide material (sin cantidad, costo, mínimo ni máximo). */
  const dispDe = (a, hay) => ({ nombre: String(a.nombre || ''), categoria: String(a.categoria || ''), unidad: String(a.unidad || ''), bodega: bodegaDe(a), codigo: String(a.codigo || ''), hay: hay == null ? num(a.cantidad) > 0 : hay });
  /** Al crear, editar o borrar un artículo, prepara las dos vistas que leen quienes piden material.
      La cantidad final sale del propio dato, del saldo del movimiento que va en el mismo lote (la cantidad se cambia con un incremento) o, si no cambia, de lo que hay hoy. */
  function conDisponibilidad(lista) {
    const movs = new Map(lista.filter(o => o[1] === 'movimientos').map(o => [o[2], o[3]])), vistas = new Set(), extra = [];
    lista.forEach(([t, col, id, datos]) => {
      if (col !== 'articulos' || vistas.has(id)) return;
      if (t === 'borrar') { vistas.add(id); extra.push(['borrar', 'disponibilidad', id], ['borrar', 'existenciasProyecto', id]); return; }
      if (t !== 'set' && !['cantidad', 'nombre', 'categoria', 'unidad', 'codigo', 'bodega'].some(k => datos && k in datos)) return;
      vistas.add(id);
      const act = artPorId(id) || {}, d = Object.assign({}, act, datos || {});
      const cant = datos && typeof datos.cantidad === 'number' ? datos.cantidad : datos && datos.ultimoMov && movs.has(datos.ultimoMov) ? num(movs.get(datos.ultimoMov).saldo) : num(act.cantidad);
      const disp = dispDe(d, cant > 0);
      extra.push(['set', 'disponibilidad', id, disp], ['set', 'existenciasProyecto', id, { ...disp, cantidad: cant }]);
    });
    return lista.concat(extra);
  }
  /** Parte las escrituras en lotes de máximo `max` artículos con movimiento (cada actualización de artículo va con su movimiento).
      Así Firebase no se pasa de su límite de lecturas al revisar las reglas de cada lote. */
  function partirLotes(lista, max) {
    const porId = col => new Map(lista.filter(o => o[1] === col).map(o => [o[2], o]));
    const movs = porId('movimientos'), disps = porId('disponibilidad'), existencias = porId('existenciasProyecto');
    const usados = new Set(), grupos = [];
    // Las reglas revisan el artículo, su movimiento y sus dos vistas en el mismo lote.
    lista.forEach(o => {
      if (usados.has(o)) return;
      const ops = [o];
      if (o[1] === 'articulos') {
        const acompanantes = [movs.get(o[3]?.ultimoMov), disps.get(o[2]), existencias.get(o[2])].filter(Boolean);
        acompanantes.forEach(x => usados.add(x));
        ops.push(...acompanantes);
      }
      grupos.push({ ops, pesado: ops.length > 1 || ['movimientos', 'disponibilidad', 'existenciasProyecto'].includes(o[1]) });
    });
    const lotes = []; let cur = [], pesados = 0;
    grupos.forEach(g => {
      if (cur.length && (pesados + (g.pesado ? 1 : 0) > max || cur.length + g.ops.length > 400)) { lotes.push(cur); cur = []; pesados = 0; }
      cur.push(...g.ops); if (g.pesado) pesados++;
    });
    if (cur.length) lotes.push(cur);
    return lotes;
  }
  /** Guarda en un lote (o en varios, si son muchos artículos). Si se tocó la cantidad de algún artículo, se revisa antes que nadie más la haya cambiado. */
  async function guardarEscrituras(lista, max, control) {
    const lotes = partirLotes(conDisponibilidad(lista), max || 5), v = vistos;
    let hechos = 0;
    try {
      for (const l of lotes) {
        const ids = Object.keys(v).filter(id => l.some(o => o[1] === 'articulos' && o[2] === id && (o[0] === 'update' || o[0] === 'mezclar')));
        const escrito = await window.nube.loteSeguro(l, Object.fromEntries(ids.map(id => [id, v[id]])), control);
        if (escrito === false) return false;
        hechos++;
      }
    } catch (e) { e.hechos = hechos; e.total = lotes.length; throw e; }
  }

  async function guardar() {
    if (guardando || !accion || !accion.ops) return;
    $('acErr').hidden = true;
    if (preparando) return fallar('Espera un momento: todavía se está preparando una foto.');
    if ($('acProy') && !accion.proyectoFijo && !datosProyecto('acProy')) return fallar(esProyecto() ? 'Escoge uno de tus proyectos abiertos.' : 'Este proyecto se cerró. Escoge otro destino.', 'acProy');
    pushPendientes = []; vistos = {};
    const act = accion, ops = act.ops();
    if (!ops) return;
    const lista = ops.filter(Boolean), envios = pushPendientes.slice();
    guardando = true; $('acPrimario').disabled = true; $('acSecundario').disabled = true;
    try {
      if (act.ejecutar) await act.ejecutar();
      const escrito = !lista.length || await guardarEscrituras(lista, act.porLotes ? 5 : 1000, act.control);
      // Si mientras tanto la persona cerró esta hoja y abrió otra, no se le cierra la nueva.
      if (accion === act) {
        A().cerrarHoja('shAccion');
        try { $('invContenido').focus({ preventScroll: true }); } catch (e) {}
      }
      A().toast(act.listo);
      if (act.alGuardar) act.alGuardar();
      if (accion === act) accion = null;
      if (escrito !== false) notificar(envios);
    } catch (e) {
      const msg = e.code === 'registro-cambio' ? 'El registro cambió. Cierra esta hoja y vuelve a abrirlo.' : window.nube.explicar(e);
      if (accion === act) fallar(msg + (e.hechos ? ' Una parte ya quedó guardada. Vuelve a abrir el registro para seguir.' : ''));
      else A().toast(msg);
    }
    finally { guardando = false; actualizarPrimario(); $('acSecundario').disabled = false; }
  }
  // Manda las notificaciones al teléfono (si hay teléfonos con avisos activados para ese rol). Nunca frena la app.
  function notificar(envios) {
    if (!window.Push || !envios.length) return;
    envios.forEach(e => Promise.resolve(window.Push.enviar(e.para, { paraCorreo: e.paraCorreo, titulo: e.titulo, texto: e.texto, url: './#inventario', etiqueta: window.Push.etiqueta('inventario', e.titulo, e.texto), sede: e.sede })).catch(() => {}));
  }


  const LIMITE_LINEAS = 100;
  const LOTE_INVENTARIO_F3 = 3;
  const botonFila = (txt, attrs, cls = 'btn small') => `<button type="button" class="${cls}" ${attrs}>${txt}</button>`;
  const conCantidad = (id, n, lbl = 'Cantidad') => `<div class="f3-pasos"><button type="button" class="btn small f3-paso" data-paso="-1" aria-label="Restar una unidad">−</button><div class="field"><label class="sr" for="${id}">${esH(lbl)}</label><input id="${id}" type="number" inputmode="numeric" min="1" max="99999" step="1" value="${esH(n)}"></div><button type="button" class="btn small f3-paso" data-paso="1" aria-label="Sumar una unidad">+</button></div>`;
  const totalesUnidad = ls => {
    const totales = new Map();
    ls.forEach(l => { const c = cantLinea(l); if (c && l.unidad) totales.set(l.unidad, (totales.get(l.unidad) || 0) + c); });
    return [...totales].map(([u, n]) => cantTxt(n, u)).join(' · ');
  };
  const cuentaLineas = ls => `${ls.length} ${ls.length === 1 ? 'artículo' : 'artículos'}`;
  const resumenLineas = ls => [cuentaLineas(ls), totalesUnidad(ls)].filter(Boolean).join(' · ');
  const barraLineas = () => `<div class="f3-cuenta-barra" id="f3CuentaBarra"><output id="f3Cuenta"></output></div><button type="button" class="btn ancho f3-agregar" id="f3Agregar" data-accion="masLinea">${window.ico('mas')}Agregar artículo</button>`;
  const botonAgregarFin = () => `<button type="button" class="btn ancho f3-agregar f3-agregar-fin" id="f3AgregarFin" hidden>${window.ico('mas')}Agregar artículo</button>`;
  const actualizarFija = n => {
    const muchas = n > 8;
    $('f3CuentaBarra')?.classList.toggle('es-fija', muchas);
    if ($('f3AgregarFin')) $('f3AgregarFin').hidden = !muchas;
  };
  const etiquetaQuitar = (fila, nombre) => {
    const b = fila && fila.querySelector('.f3-quitar');
    if (!b) return;
    const txt = nombre ? 'Quitar ' + nombre : 'Quitar este artículo';
    b.setAttribute('aria-label', txt);
    b.title = txt;
  };
  const UMBRAL_CONFIANZA_IA = 0.75;
  const panelPegar = () => `<details class="f3-panel plegable"><summary>Pegar una lista</summary><div class="f3-panel-cuerpo">
    <div class="field"><label for="f3Texto">Lista de Excel o correo</label><textarea id="f3Texto" rows="4" maxlength="24000" data-no-cambio placeholder="5 camisas talla M"></textarea></div>
    <div class="f3-pegar-acciones">${botonFila('Revisar lista', 'id="f3Leer"')}${window.IA_PEDIDOS === true ? botonFila('Leer con IA (prueba)', 'id="f3LeerIa"', 'btn small ghost') : ''}</div>
    <p id="f3Aviso" class="meta" role="status" aria-live="polite"></p><div id="f3Previa"></div>
    ${botonFila('Agregar selección', 'id="f3UsarLista" hidden', 'btn small primary')}</div></details>`;

  function conectarPegar(bodega, agregar, fuera = false) {
    let previa = [], lectura = 0;
    const pintarPrevia = (lista, avisoFijo, desdeIa = false) => {
      const propios = opcionesPedido(bodega()).propios;
      const omitidas = Math.max(0, lista.length - LIMITE_LINEAS);
      previa = lista.slice(0, LIMITE_LINEAS);
      let avisoTxt = avisoFijo || '';
      if (!avisoTxt) {
        if (omitidas) avisoTxt = `Revisa las primeras 100 líneas. Quedaron ${omitidas} fuera de esta revisión.`;
        else if (!previa.length) avisoTxt = desdeIa ? 'Gemini no encontró artículos en ese texto.' : 'Pega al menos una línea.';
        else if (desdeIa) {
          const dudas = previa.filter(l => l.bajaConfianza).length;
          avisoTxt = dudas
            ? `Leído con Gemini: ${previa.length} ${previa.length === 1 ? 'línea' : 'líneas'} (${dudas} con baja confianza para revisar).`
            : `Leído con Gemini: ${previa.length} ${previa.length === 1 ? 'línea lista' : 'líneas listas'}.`;
        }
      } else if (omitidas) {
        avisoTxt += ` Revisa las primeras 100 líneas (quedaron ${omitidas} fuera).`;
      }
      $('f3Aviso').textContent = avisoTxt;
      $('f3Previa').innerHTML = previa.map((l, i) => {
        const estadoTxt = l.estado === 'ausente' ? 'No está en la bodega' : l.estado === 'revisar' ? 'Revisar' : 'Coincide';
        const tagDuda = l.bajaConfianza ? `<span class="f3-previa-tag">Baja confianza${typeof l.confianza === 'number' ? ' (' + Math.round(l.confianza * 100) + ' %)' : ''}</span>` : '';
        const notaTxt = l.nota ? ' · ' + esH(l.nota) : '';
        return `<div class="f3-previa${l.bajaConfianza ? ' f3-previa-duda' : ''}"><label><input type="checkbox" id="f3Elegir${i}" data-no-cambio ${l.estado === 'lista' ? 'checked' : ''} ${l.cantidad ? '' : 'disabled'}>
          <span><span class="f3-previa-txt"><span>${esH(l.texto)}</span>${tagDuda}</span><small>${esH(estadoTxt)}${l.articulo ? ' · ' + esH(l.articulo.nombre) : ''}${l.cantidad ? ' · ' + esH(cantTxt(l.cantidad, l.unidad || l.articulo?.unidad)) : ' · Cantidad inválida'}${notaTxt}</small></span></label>
          ${l.estado === 'lista' ? '' : campoSel('f3Corregir' + i, 'Artículo de esta línea', [['', fuera ? 'Comprar por nombre' : 'Escoge un artículo'], ...propios.map(a => [a.id, a.nombre])], l.articulo?.id || '')}</div>`;
      }).join('');
      $('f3UsarLista').hidden = !previa.length;
    };
    const leerLocal = async (avisoFijo = '') => {
      const texto = $('f3Texto'), mia = ++lectura;
      const { leerLista } = await import('./lista-pedido.js?v=1');
      if (mia !== lectura || $('f3Texto') !== texto) return;
      pintarPrevia(leerLista(texto.value, opcionesPedido(bodega()).propios), avisoFijo, false);
    };
    $('f3Leer').onclick = () => leerLocal('');
    const btnIa = $('f3LeerIa');
    if (btnIa) {
      btnIa.onclick = async () => {
        const texto = $('f3Texto'), crudo = texto.value.trim();
        if (!crudo) { $('f3Aviso').textContent = 'Pega al menos una línea.'; return; }
        const mia = ++lectura, btnLocal = $('f3Leer');
        btnIa.disabled = true; btnLocal.disabled = true;
        $('f3UsarLista').hidden = true;
        $('f3Aviso').textContent = 'Leyendo con Gemini…';
        $('f3Previa').innerHTML = `<div class="leyendo">${UI.esqueleto(2)}</div>`;
        let ctl, timer;
        try {
          const base = String(window.AGENTE_DEMO?.url || '').replace(/\/+$/, '');
          if (!base || crudo.length > 12000) throw new Error('no-disponible');
          const propios = opcionesPedido(bodega()).propios;
          const articulos = propios.slice(0, 600).map(a => ({ id: a.id, nombre: a.nombre, unidad: a.unidad || '', categoria: a.categoria || '' }));
          const token = await window.nube.token();
          ctl = new AbortController();
          timer = setTimeout(() => ctl.abort(), 30000);
          const r = await fetch(base + '/pedido', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
            body: JSON.stringify({ texto: crudo, articulos }),
            signal: ctl.signal
          });
          clearTimeout(timer);
          const j = await r.json().catch(() => null);
          if (!r.ok || !j || !j.ok || !Array.isArray(j.lineas)) throw new Error((j && j.error) || 'gemini');
          if (mia !== lectura || $('f3Texto') !== texto) return;
          const porId = new Map(propios.map(a => [a.id, a]));
          const lineasIa = j.lineas.map(g => {
            const art = g && typeof g.articuloId === 'string' ? porId.get(g.articuloId) || null : null;
            const n = Number(g && g.cantidad);
            const cant = Number.isInteger(n) && n > 0 && n <= 99999 ? n : 0;
            const cf = Number(g && g.confianza);
            const confianza = Number.isFinite(cf) ? Math.max(0, Math.min(1, cf)) : 0;
            const bajaConfianza = !art || !cant || confianza < UMBRAL_CONFIANZA_IA;
            const estado = !art ? 'ausente' : bajaConfianza ? 'revisar' : 'lista';
            const nombre = String(g && g.nombre || '').trim();
            const txtLinea = String(g && g.texto || '').trim() || nombre;
            return {
              texto: txtLinea, nombre: nombre || txtLinea, cantidad: cant,
              unidad: String(g && g.unidad || '').trim(),
              articulo: art, estado, confianza, bajaConfianza,
              nota: String(g && g.nota || '').trim()
            };
          }).filter(l => l.texto);
          pintarPrevia(lineasIa, '', true);
        } catch (e) {
          clearTimeout(timer);
          if (mia !== lectura || $('f3Texto') !== texto) return;
          await leerLocal('No se pudo leer con IA. Usé el lector normal.');
        } finally {
          if ($('f3Texto') === texto) {
            btnIa.disabled = false;
            btnLocal.disabled = false;
          }
        }
      };
    }
    $('f3UsarLista').onclick = () => {
      const ls = previa.flatMap((l, i) => {
        if (!$('f3Elegir' + i).checked) return [];
        const a = $('f3Corregir' + i) ? artPorId(valor('f3Corregir' + i)) : l.articulo;
        if (a && bodegaDe(a) === bodega()) return [{ a, cantidad: l.cantidad }];
        return fuera && !a ? [{ a: null, cantidad: l.cantidad, nombre: l.nombre, unidad: l.unidad }] : [];
      });
      if (!ls.length) { $('f3Aviso').textContent = 'Marca las líneas y escoge un artículo para cada una.'; return; }
      if (!agregar(ls)) return;
      $('f3Previa').replaceChildren();
      $('f3Texto').value = '';
      $('f3UsarLista').hidden = true;
      $('f3Aviso').textContent = '';
      $('f3Texto').closest('details').open = false;
    };
  }

  function tecladoLineas(contenedor) {
    contenedor.addEventListener('click', e => {
      const b = e.target.closest('[data-paso]');
      if (!b) return;
      const input = b.parentElement.querySelector('input');
      input.value = Math.max(1, Math.min(99999, (Number(input.value) || 0) + Number(b.dataset.paso)));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    contenedor.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.matches('.f3-pasos input')) return;
      e.preventDefault();
      const campos = [...contenedor.querySelectorAll('.f3-pasos input')];
      const siguiente = campos[campos.indexOf(e.target) + 1];
      (siguiente || $('f3Agregar'))?.focus();
      siguiente?.select();
    });
  }

  const avisoBorrador = '<div id="f3Borrador" class="aviso warn f3-barra" hidden><button type="button" class="btn small" id="f3Seguir"></button><button type="button" class="btn small ghost" id="f3Cero">Empezar de cero</button></div>';
  const VIGENCIA_BORRADOR_PEDIDO = 7 * 864e5;
  function conectarBorrador(tipo, leer, restaurar, limpiar, destino) {
    const caja = $('f3Borrador'), usuario = window.nube.correo();
    const clave = () => JSON.stringify(['inv.borrador', usuario, destino(), tipo]);
    const ultimo = JSON.stringify(['inv.borrador.ultimo', usuario, tipo]);
    const borrar = k => { try { localStorage.removeItem(k); } catch { /* almacenamiento privado */ } };
    const obtener = k => {
      try {
        const raw = localStorage.getItem(k);
        if (raw === null) return null;
        const borrador = JSON.parse(raw);
        const fecha = Date.parse(borrador?.fecha);
        if (Number.isFinite(fecha) && Date.now() - fecha < VIGENCIA_BORRADOR_PEDIDO) return borrador;
      } catch { /* almacenamiento privado o borrador dañado */ }
      borrar(k);
      return null;
    };
    const proyecto = $('acProy');
    if (proyecto && !destino()) {
      try {
        const anterior = localStorage.getItem(ultimo);
        if (anterior) {
          if (!obtener(JSON.stringify(['inv.borrador', usuario, anterior, tipo]))) borrar(ultimo);
          else if ([...proyecto.options].some(o => o.value === anterior && !o.disabled)) proyecto.value = anterior;
        }
      } catch { /* almacenamiento privado */ }
    }
    let k = clave(), pendiente, edito = false, id = window.nube.uid() + '_' + window.nube.idNuevo(tipo);
    const ofrecer = () => {
      pendiente = obtener(k); edito = false;
      caja.hidden = !pendiente;
      if (pendiente) $('f3Seguir').textContent = `Seguir con el borrador (${cuentaLineas(pendiente.lineas)}, de hace ${A().hace(pendiente.fecha).replace(/^hace\s+/, '')})`.replace('de hace hoy', 'de hoy');
    };
    const guardar = () => {
      if (clave() !== k) {
        const anterior = obtener(k);
        const siguiente = clave();
        if (!obtener(siguiente) && anterior?.id === id && !JSON.parse(k)[2]) borrar(k);
        else id = window.nube.uid() + '_' + window.nube.idNuevo(tipo);
        k = siguiente;
        ofrecer();
        if (pendiente) return;
      }
      if (pendiente) edito = true;
      try {
        localStorage.setItem(k, JSON.stringify({ ...leer(), id, fecha: ahora() }));
        localStorage.setItem(ultimo, destino());
      }
      catch { /* El formulario sigue disponible si el teléfono no permite guardar. */ }
    };
    $('f3Seguir').onclick = () => {
      const d = pendiente;
      if (!d) return;
      restaurar(d);
      id = d.id || id;
      pendiente = null;
      caja.hidden = true;
    };
    $('f3Cero').onclick = () => {
      borrar(k);
      pendiente = null;
      caja.hidden = true;
      limpiar();
    };
    ofrecer();
    return { guardar, id: () => id, borrar: () => { if (obtener(k)?.id === id) borrar(k); }, listo: () => !pendiente || edito || fallar('Escoge si quieres seguir con el borrador o empezar de cero.') };
  }

  function editorMaterial({ tipo, bodega, inicial, alCambiar }) {
    const cont = $('f3Lineas');
    let consecutivo = 0, porDefecto = !inicial.length;
    let cacheBodega, opciones;
    const htmlOpciones = id => {
      const bod = bodega();
      if (cacheBodega !== bod) { cacheBodega = bod; opciones = htmlOpcionesPedido(bod, ''); }
      return id && !opciones.includes(`value="${esH(id)}"`)
        ? `<option value="${esH(id)}">${esH(artPorId(id)?.nombre || 'Artículo que ya no está')}</option>` + opciones : opciones;
    };
    const selectores = () => [...cont.querySelectorAll('.f3-fila')];
    const leer = () => {
      const indice = window.UI.indice(articulos());
      return selectores().map(f => {
      const articuloId = f.querySelector('select').value, a = indice.get(articuloId);
      return { articuloId, articulo: a?.nombre || '', unidad: a?.unidad || '', cantidad: Number(f.querySelector('.f3-pasos input').value),
        bodega: a ? bodegaDe(a) : '', nota: f.querySelector('[data-nota]')?.value.trim() || '' };
      });
    };
    const actualizar = () => {
      const ls = leer();
      $('f3Cuenta').textContent = resumenLineas(ls);
      actualizarFija(ls.length);
    };
    const lineaHtml = (d = {}, indice = null) => {
      const i = consecutivo++, numL = i + 1, art = i ? 'pmArt' + i : 'acArt', c = i ? 'pmCant' + i : 'acCant';
      const nom = (d.articuloId && (indice ? indice.get(d.articuloId) : artPorId(d.articuloId))?.nombre) || '';
      const qTxt = nom ? 'Quitar ' + nom : 'Quitar artículo ' + numL;
      const conNota = !!d.nota;
      return `<div class="f3-fila"><div class="field f3-art"><label class="sr" for="${art}">Artículo ${numL}</label><select id="${art}">${d.articuloId ? htmlOpciones(d.articuloId).replace('value="' + esH(d.articuloId) + '"', 'value="' + esH(d.articuloId) + '" selected') : htmlOpciones('')}</select></div>
        <div class="f3-ctrl">${conCantidad(c, d.cantidad ?? 1, 'Cantidad artículo ' + numL)}<div class="f3-acc">${tipo === 'kit' ? '' : `<button type="button" class="btn small ghost f3-nota-btn${conNota ? ' tiene-nota' : ''}" data-nota-btn aria-expanded="${conNota ? 'true' : 'false'}" aria-controls="f3Nota${i}">${window.ico('lapiz')}Nota</button>`}<button type="button" class="btn small ghost f3-quitar" data-quitar-f3 aria-label="${esH(qTxt)}" title="${esH(qTxt)}">${window.ico('borrar')}</button></div></div>
        ${tipo === 'kit' ? '' : `<div class="f3-nota-caja" id="f3Nota${i}"${conNota ? '' : ' hidden'}><input type="text" maxlength="160" data-nota aria-label="Nota de este artículo" placeholder="Nota opcional…" value="${esH(d.nota || '')}"></div>`}</div>`;
    };
    const llenar = ls => {
      consecutivo = 0;
      const indice = window.UI.indice(articulos());
      cont.innerHTML = (ls.length ? ls : [{}]).map(d => lineaHtml(d, indice)).join('');
      actualizar();
    };
    const cambio = () => { actualizar(); alCambiar(); };
    const agregar = ls => {
      const filas = selectores(), actuales = leer(), planeadas = new Map();
      const reemplazar = porDefecto && filas.length === 1;
      if (reemplazar) { filas.pop(); actuales.pop(); }
      for (const { a, cantidad } of ls) planeadas.set(a.id, (planeadas.get(a.id) || 0) + cantidad);
      const nueva = [...planeadas.keys()].filter(id => !actuales.some(l => l.articuloId === id)).length;
      if (filas.length + nueva > LIMITE_LINEAS) return fallar('Puedes agregar hasta 100 artículos.');
      if ([...planeadas].some(([id, n]) => n + (actuales.find(l => l.articuloId === id)?.cantidad || 0) > 99999)) return fallar('Solo puedes pedir hasta 99.999 unidades por línea.');
      if (reemplazar) cont.replaceChildren();
      porDefecto = false;
      const indice = window.UI.indice(articulos()), nuevas = [];
      for (const [id, n] of planeadas) {
        const pos = actuales.findIndex(l => l.articuloId === id);
        if (pos >= 0) filas[pos].querySelector('.f3-pasos input').value = actuales[pos].cantidad + n;
        else nuevas.push(lineaHtml({ articuloId: id, cantidad: n }, indice));
      }
      cont.insertAdjacentHTML('beforeend', nuevas.join(''));
      cambio();
      return true;
    };
    cont.oninput = cont.onchange = e => {
      porDefecto = false;
      const fila = e.target.closest('.f3-fila');
      if (fila && e.target.tagName === 'SELECT') etiquetaQuitar(fila, artPorId(e.target.value)?.nombre || '');
      if (fila && e.target.matches('[data-nota]')) fila.querySelector('[data-nota-btn]')?.classList.toggle('tiene-nota', !!e.target.value.trim());
      cambio();
    };
    cont.onclick = e => {
      const nb = e.target.closest('[data-nota-btn]');
      if (nb) {
        const caja = $(nb.getAttribute('aria-controls'));
        if (!caja) return;
        const abrir = caja.hidden;
        caja.hidden = !abrir;
        nb.setAttribute('aria-expanded', abrir ? 'true' : 'false');
        if (abrir) caja.querySelector('input')?.focus();
        return;
      }
      const b = e.target.closest('[data-quitar-f3]');
      if (!b) return;
      porDefecto = false;
      b.closest('.f3-fila').remove();
      $('f3Agregar').focus();
      cambio();
    };
    const agregarUna = () => {
      if (cont.children.length >= LIMITE_LINEAS) return fallar('Puedes agregar hasta 100 artículos.');
      cont.insertAdjacentHTML('beforeend', lineaHtml());
      cont.lastElementChild.querySelector('select').focus();
      cambio();
    };
    $('f3Agregar').onclick = agregarUna;
    $('f3Agregar').removeAttribute('data-accion');
    if ($('f3AgregarFin')) $('f3AgregarFin').onclick = agregarUna;
    llenar(inicial);
    return { leer, llenar: ls => { porDefecto = !ls.length; llenar(ls); }, agregar, actualizarBodega: remapear => llenar(leer().map(l => {
      const a = artPorId(l.articuloId);
      const propio = remapear && a ? opcionesPedido(bodega()).propios.find(p => mismoArt(p, a)) : null;
      return propio ? { ...l, articuloId: propio.id } : l;
    })) };
  }


  /* ---------- acciones: compras ---------- */
  let cotizaciones = [], extrasN = 0;
  /** La bodega que sale por defecto para un artículo nuevo: la última que escogió la persona (si es válida) y, si no, Riohacha. */
  const bodegaNuevaDefecto = () => leerMiBodega() || BODEGAS[0];
  const MAX_EXTRA = LIMITE_LINEAS - 1, optionsHtml = (ops, v) => ops.map(([val, txt]) => `<option value="${esH(val)}"${val === v ? ' selected' : ''}>${esH(txt)}</option>`).join('');
  const filaExtra = n => `<div class="linea-extra" data-n="${n}">
    <div class="f3-comp-top">
      <div class="field"><label class="sr" for="lxVa${n}">Artículo ${n + 2}: ¿va a la bodega?</label><select id="lxVa${n}" data-lx="va">${optionsHtml([['no', 'No va a la bodega'], ['si', 'Sí, va a la bodega']], 'no')}</select></div>
      <div class="field"><label class="sr" for="lxUni${n}">Unidad artículo ${n + 2}</label><select id="lxUni${n}" data-lx="uni">${optionsHtml(UNIDADES.map(u => [u, u]), 'unidades')}</select></div>
    </div>
    <div class="field" id="lxBox${n}" hidden><label class="sr" for="lxArt${n}">Artículo ${n + 2} de la bodega</label><select id="lxArt${n}" data-lx="art">${accion.menuCompra || optionsHtml(opsArtCompra(), NUEVO_ART)}</select></div>
    <div id="lxBodBox${n}" hidden><div class="f3-comp-par"><div class="field"><label class="sr" for="lxBod${n}">¿En qué bodega va?</label><select id="lxBod${n}" data-lx="bod">${optionsHtml(BODEGAS.map(b => [b, b]), bodegaNuevaDefecto())}</select></div>
      <div class="field"><label class="sr" for="lxCat${n}">Categoría</label><select id="lxCat${n}" data-lx="cat">${optionsHtml(CATEGORIAS.map(x => [x, x]), 'Otro')}</select></div></div></div>
    <div class="field"><label class="sr" for="lxQue${n}">Artículo ${n + 2}: qué se va a comprar</label><input id="lxQue${n}" data-lx="que" type="text" maxlength="100" autocomplete="off" placeholder="Qué se va a comprar"></div>
    <div class="f3-comp-ctrl">${conCantidad('lxCant' + n, 1, 'Cantidad artículo ' + (n + 2)).replace('<input', '<input data-lx="cant"')}
      <div class="field f3-val"><label class="sr" for="lxVal${n}">Valor total artículo ${n + 2} (pesos)</label><input id="lxVal${n}" data-lx="val" type="number" inputmode="numeric" min="0" step="1" placeholder="Valor ($)"></div>
      <button class="btn small ghost f3-quitar" type="button" data-accion="quitarLinea" data-n="${n}" aria-label="Quitar artículo ${n + 2}" title="Quitar artículo ${n + 2}">${window.ico('borrar')}</button></div></div>`;

  function camposCompra(n) {
    if (n < 0) return { va: 'acVa', art: 'acArt', que: 'acQue', cant: 'acCant', uni: 'acUni', cat: 'acCat', val: 'acValor', bod: 'acBodNuevo' };
    return Object.fromEntries(['va', 'art', 'que', 'cant', 'uni', 'cat', 'val', 'bod'].map(k => [k, 'lx' + k[0].toUpperCase() + k.slice(1) + n]));
  }
  const filasCompra = () => [-1, ...Array.from($('acExtra').children, f => Number(f.dataset.n))];
  const leerCompra = n => Object.fromEntries(Object.entries(camposCompra(n)).map(([k, id]) => [k, valor(id)]));
  function llenarCompra(n, d) {
    const ids = camposCompra(n);
    if (!d) return;
    for (const [k, id] of Object.entries(ids)) $(id).value = d[k] ?? '';
    const b = n < 0 ? ['acArtBox', 'acBodNuevoBox'] : ['lxBox' + n, 'lxBodBox' + n];
    $(b[0]).hidden = d.va !== 'si';
    $(b[1]).hidden = d.va !== 'si' || d.art !== NUEVO_ART;
    etiquetaQuitar($(ids.que)?.closest('.linea-extra'), d.que || '');
  }
  const compraDeArticulo = (a, n) => ({ va: 'si', art: a.id, que: a.nombre, cant: n, uni: a.unidad, cat: CATEGORIAS.includes(a.categoria) ? a.categoria : 'Otro', val: num(a.costo) * n, bod: bodegaDe(a) });
  function cuentaCompra() {
    const ls = filasCompra().map(leerCompra).map(l => ({ cantidad: num(l.cant), unidad: l.uni, valor: num(l.val) }));
    $('f3Cuenta').textContent = resumenLineas(ls) + ' · ' + A().cop(ls.reduce((s, l) => s + l.valor, 0));
    actualizarFija(ls.length);
  }
  function agregarCompra(ls, borrarInicial = false) {
    const filas = filasCompra();
    const actuales = filas.map(leerCompra);
    const entradas = new Map();
    for (const { a, cantidad, nombre, unidad } of ls) {
      const clave = a ? a.id : 'fuera:' + normNom(nombre) + ':' + unidad;
      const previa = entradas.get(clave);
      entradas.set(clave, { a, nombre, unidad, cantidad: cantidad + (previa?.cantidad || 0) });
    }
    const nuevas = [...entradas.values()].filter(l => !l.a || !actuales.some(x => x.va === 'si' && x.art === l.a.id)).length;
    const vacia = borrarInicial && filas.length === 1 && !actuales[0].que && !actuales[0].val;
    if (filas.length + nuevas - Number(vacia) > LIMITE_LINEAS) return fallar('Una compra puede llevar hasta 100 artículos.');
    if ([...entradas.values()].some(l => l.cantidad + num(actuales.find(x => x.va === 'si' && x.art === l.a?.id)?.cant) > 99999)) return fallar('Solo puedes comprar hasta 99.999 unidades por línea.');
    let inicial = vacia;
    for (const { a, cantidad, nombre, unidad } of entradas.values()) {
      const i = a ? actuales.findIndex(x => x.va === 'si' && x.art === a.id) : -1;
      if (i >= 0) {
        const d = actuales[i];
        llenarCompra(filas[i], { ...d, cant: num(d.cant) + cantidad, val: num(d.val) + num(a.costo) * cantidad });
      } else {
        const n = inicial ? -1 : masLinea(false);
        inicial = false;
        llenarCompra(n, a ? compraDeArticulo(a, cantidad) : { va: 'no', art: NUEVO_ART, que: nombre, cant: cantidad, uni: unidad || 'unidades', cat: 'Otro', bod: bodegaNuevaDefecto() });
      }
    }
    cuentaCompra();
    return true;
  }


  /** `solId`: el pedido de material del que nace esta compra (queda guardado en la compra como `solicitudId`). */
  function pedirCompra(artId, cantSug, otros, solId, faltantes) {
    const a = artId ? artPorId(artId) : null;
    const origen = solId ? D().solicitudes.find(s => s.id === solId) : undefined;
    const sug = cantSug || (a ? Math.max(1, num(a.maximo) - num(a.cantidad)) : 1);
    const general = esGerenteGeneral(), aut = autorizadorDe({ pideRol: persona().rol, estado: 'pedido' }), monto = A().montoGerente(), quienAut = aut === 'gerente' ? 'el Gerente general' : persona().prueba ? nombreRol(aut) : 'la Jefe o el Coordinador de compras';
    cotizaciones = []; extrasN = 0;
    let borrador;
    abrirAccion({
      proyectoFijo: !!faltantes,
      titulo: hagoCompras() ? 'Hacer una compra' : 'Pedir una compra',
      sub: general ? `Como Gerente general no necesitas que nadie la autorice: queda autorizada y le llega el aviso a ${nombreRol('compras')} para comprarla.`
        : hagoCompras() ? `Escribe qué vas a comprar. Antes de comprar, ${quienAut} la autoriza (le llega el aviso)${aut === 'coordina' ? `; si vale más de ${A().cop(monto)}, después la autoriza el Gerente general` : ''}.`
        : `Escribe qué se va a comprar. Le llega el aviso a ${quienAut} para que la autorice${aut === 'coordina' ? `; si vale más de ${A().cop(monto)}, después la autoriza el Gerente general` : ''}.`,
      campos: (faltantes ? campoSel('acProy', 'Proyecto del pedido', [[origen.proyectoId || '', nombreProyecto(origen) || 'Oficina']], origen.proyectoId || '') : elegirProyecto('acProy', origen)) + avisoBorrador + campoSel('f3BodCompra', 'Bodega para buscar', BODEGAS.map(b => [b, b]), origen ? bodegaSol(origen) : a ? bodegaDe(a) : bodegaNuevaDefecto()) + panelPegar() + barraLineas() + '<div class="f3-compra-lista"><div class="linea-extra f3-compra">' +
        `<div class="field"><label class="sr" for="acVa">Artículo 1: ¿va a la bodega?</label><select id="acVa">${optionsHtml([['no', 'No va a la bodega: se entrega a quien la pide'], ['si', 'Sí, va a la bodega: se suma a un artículo']], a ? 'si' : 'no')}</select></div>` +
        `<div id="acArtBox"${a ? '' : ' hidden'}><div class="field"><label class="sr" for="acArt">Artículo 1 de la bodega</label><select id="acArt">${optionsHtml(opsArtCompra(), a ? a.id : NUEVO_ART)}</select></div><span class="meta">Escoge «Artículo nuevo» si todavía no está en la bodega: se crea cuando se reciba la compra.</span>
          <div id="acBodNuevoBox"${a ? ' hidden' : ''}><div class="field"><label class="sr" for="acBodNuevo">¿En qué bodega va?</label><select id="acBodNuevo">${optionsHtml(BODEGAS.map(b => [b, b]), bodegaNuevaDefecto())}</select></div></div></div>` +
        `<div class="f3-comp-par"><div class="field"><label class="sr" for="acUni">Unidad</label><select id="acUni">${optionsHtml(UNIDADES.map(u => [u, u]), a ? a.unidad : 'unidades')}</select></div><div class="field"><label class="sr" for="acCat">Categoría</label><select id="acCat">${optionsHtml(CATEGORIAS.map(x => [x, x]), a && CATEGORIAS.includes(a.categoria) ? a.categoria : 'Otro')}</select></div></div>` +
        `<div class="field"><label class="sr" for="acQue">Artículo 1: qué se va a comprar</label><input id="acQue" type="text" maxlength="100" autocomplete="off" value="${esH(a ? a.nombre : '')}" placeholder="Qué se va a comprar (ej: botas talla 40)"></div>` +
        `<div class="f3-comp-ctrl">${conCantidad('acCant', sug, 'Cantidad artículo 1')}<div class="field f3-val"><label class="sr" for="acValor">Valor total de este artículo (pesos)</label><input id="acValor" type="number" inputmode="numeric" min="0" step="1" value="${esH(a ? num(a.costo) * sug : '')}" placeholder="Valor ($)"></div><button type="button" class="btn small ghost f3-quitar" data-accion="quitarCompraInicial" aria-label="${esH(a ? 'Quitar ' + a.nombre : 'Quitar artículo 1')}" title="${esH(a ? 'Quitar ' + a.nombre : 'Quitar artículo 1')}">${window.ico('borrar')}</button></div>` +
        '</div><div id="acExtra"></div></div>' + botonAgregarFin() +
        campoProv('acProvSug', 'A quién se le va a comprar (opcional)', a ? a.proveedor : '', 'Ej: Ferretería El Faro', 80) +
        campoTxt('acPara', 'Para qué', a ? 'Reponer la bodega' : '', 'Ej: para la cuadrilla de campo', 140) +
        '<p class="meta">Si el proyecto tiene coordinador, Compras cotiza y el proyecto confirma antes de autorizar.</p>' +
        `<div class="field"><span class="lbl">Cotizaciones (opcional, hasta 3 fotos)</span><label class="btn foto-btn"><span data-ico="camara"></span><span id="acCotTxt">Adjuntar fotos de cotizaciones</span><input id="acCot" class="archivo-oculto" type="file" accept="image/*" multiple></label><div id="acCotVer" class="cot-mini"></div></div>`,
      primario: hagoCompras() ? 'Enviar para autorizar' : 'Pedir la compra', icono: 'enviar',
      listo: general ? `Listo: compra autorizada. Le llegó el aviso a ${nombreRol('compras')} para comprarla.` : hagoCompras() ? `Listo: le llegó el aviso a ${quienAut}. Cuando la autorice, haces la compra y la registras.` : `Listo: compra pedida. Le llegó el aviso a ${quienAut} para autorizarla.`,
      ops: () => {
        if (!borrador.listo()) return false;
        const nuevoP = valor('acVa') === 'si' && valor('acArt') === NUEVO_ART, art = valor('acVa') === 'si' ? artPorId(valor('acArt')) : null, n = entero('acCant'), v = entero('acValor');
        if (!valor('acQue')) return fallar('Escribe qué se va a comprar.', 'acQue');
        if (!(n > 0 && n <= 99999)) return fallar('Escribe una cantidad entera entre 1 y 99.999.', 'acCant');
        if (!Number.isSafeInteger(v) || v <= 0) return fallar('Escribe el valor de este artículo en pesos, sin puntos ni comas.', 'acValor');
        if (!valor('acPara')) return fallar('Escribe para qué es la compra.', 'acPara');
        if (nuevoP && !BODEGAS.includes(valor('acBodNuevo'))) return fallar('Escoge en qué bodega va el artículo nuevo.', 'acBodNuevo');
        const lineas = [nuevoP ? { que: valor('acQue'), cantidad: n, unidad: valor('acUni'), valor: v, articuloId: '', bodega: valor('acBodNuevo'), nuevo: true, categoria: valor('acCat') }
          : { que: valor('acQue'), cantidad: n, unidad: valor('acUni'), valor: v, articuloId: art ? art.id : '', bodega: art ? bodegaDe(art) : '' }], focos = ['acArt'];
        for (const f of document.querySelectorAll('#acExtra .linea-extra')) {
          const g = k => f.querySelector(`[data-lx="${k}"]`), q = g('que').value.trim(), c = Number(g('cant').value), val = Number(g('val').value), nv = g('va').value === 'si' && g('art').value === NUEVO_ART, ar = g('va').value === 'si' ? artPorId(g('art').value) : null;
          if (!q) return fallar('Escribe qué se va a comprar en cada artículo que agregaste.', g('que').id);
          if (!(Number.isInteger(c) && c > 0 && c <= 99999)) return fallar('La cantidad de cada artículo debe ser un número entero mayor que 0.', g('cant').id);
          if (!(Number.isSafeInteger(val) && val > 0)) return fallar('Escribe el valor total de cada artículo en pesos, sin puntos ni comas.', g('val').id);
          if (nv && !BODEGAS.includes(g('bod').value)) return fallar('Escoge en qué bodega va cada artículo nuevo.', g('bod').id);
          lineas.push(nv ? { que: q, cantidad: c, unidad: g('uni').value, valor: val, articuloId: '', bodega: g('bod').value, nuevo: true, categoria: g('cat').value }
            : { que: q, cantidad: c, unidad: ar ? ar.unidad : g('uni').value, valor: val, articuloId: ar ? ar.id : '', bodega: ar ? bodegaDe(ar) : '' });
          focos.push(g('art').id);
        }
        // Un artículo nuevo no puede ser uno que ya está en esa bodega (mismo nombre y unidad) ni estar dos veces en la compra.
        for (let i = 0; i < lineas.length; i++) {
          const l = lineas[i]; if (!l.nuevo) continue;
          // Con el mismo nombre ya no importa la unidad: en la misma bodega no puede haber dos artículos con el mismo nombre.
          const ya = articulos().find(x => bodegaDe(x) === l.bodega && normNom(x.nombre) === normNom(l.que));
          if (ya) return fallar(ya.unidad === l.unidad ? `Ya existe «${ya.nombre}» en la bodega de ${l.bodega}: escógelo en la lista.` : `Ya existe «${ya.nombre}» en la bodega de ${l.bodega}, pero en «${ya.unidad}». Escógelo en la lista o cámbiale el nombre al nuevo.`, focos[i]);
          if (lineas.findIndex(x => x.nuevo && x.bodega === l.bodega && normNom(x.que) === normNom(l.que)) !== i) return fallar(`El artículo nuevo «${l.que}» está dos veces en esta compra.`, focos[i]);
        }
        const repetida = lineas.find((l, i) => l.articuloId && lineas.findIndex(x => x.articuloId === l.articuloId) !== i);
        if (repetida) return fallar(`El artículo «${repetida.que}» está dos veces en esta compra.`, 'acQue');
        const abierta = !faltantes && lineas.find(l => l.articuloId && compraAbierta(l.articuloId));
        if (abierta) return fallar(`Ya hay una compra en curso de ${abierta.que}. Revísala en Compras.`, 'acArt');
        const unico = lineas.length === 1, total = lineas.reduce((x, l) => x + l.valor, 0);
        const { proyectoId, proyecto } = faltantes ? { proyectoId: origen.proyectoId || '', proyecto: origen.proyecto || '' } : datosProyecto('acProy', origen), resumenTxt = unico ? valor('acQue') : `${valor('acQue')} y ${lineas.length - 1} más`;
        const requiere = !!responsable({ proyectoId });
        if (requiere) accion.listo = 'Compra pedida. Compras debe cotizarla para que el proyecto confirme.';
        const doc = Object.assign({ que: resumenTxt, cantidad: unico ? n : lineas.reduce((x, l) => x + l.cantidad, 0), unidad: unico ? valor('acUni') : 'artículos', categoria: valor('acCat'), valorAprox: total,
          paraQue: valor('acPara') + (proyecto ? ` (${proyecto})` : ''), proyectoId, proyecto, proveedorSug: valor('acProvSug'), lineas, cotizaciones: cotizaciones.slice(),
          pide: persona().nombre, pideRol: persona().rol, autoriza: general && !requiere ? persona().nombre : '', autorizaJefe: '', estado: general && !requiere ? 'autorizado' : 'pedido', proveedor: '', valorReal: 0, fechaPedido: A().hoyISO(), fechaCompra: '', entregadoA: '', motivoRechazo: '',
          articuloId: unico && art ? art.id : '', factura: '', revisada: false }, misMarcas());
        if (solId) doc.solicitudId = solId;
        // Lo que pide el Gerente general nace autorizado; en un proyecto queda autorizado cuando el coordinador confirma la cotización.
        if (general && requiere) doc.pideGeneral = true;
        doc.historial = [{ fecha: ahora(), texto: solId ? 'Pidió la compra para un pedido de material' : 'Pidió la compra', por: persona().nombre }];
        if (general && !requiere) { doc.autorizaCorreo = window.nube.correo(); doc.historial.push({ fecha: ahora(), texto: 'Autorizó la compra (Gerente general: lo que pide no necesita autorización)', por: persona().nombre }); }
        if (!Number.isSafeInteger(total)) return fallar('El total de la compra es demasiado grande.');
        const id = faltantes ? 'co-falta-' + solId : borrador.id();
        accion.control = { col: 'compras', id, crear: true };
        return [['set', 'compras', id, doc],
          requiere ? aviso('compras', 'Compra por cotizar', proyecto + ' · ' + resumenTxt, true)
            : general ? aviso('compras', 'Compra autorizada: hay que comprar', `${persona().nombre} autorizó comprar ${resumenTxt} por ${A().cop(total)}.`)
            : aviso(ROL_DE[aut], 'Compra por autorizar', `${persona().nombre} pide comprar ${resumenTxt} por ${A().cop(total)}.`),
          !requiere && !general ? avisoJefe(doc) : null,
          requiere || general ? correoCompra({ ...doc, id }, requiere ? 'compra-para-cotizar' : 'compra-autorizada') : correoCola({
            tipo: 'compra-por-autorizar',
            paraCorreo: aut === 'gerente' ? 'rol:gerente-general' : 'rol:coordcompras',
            asunto: 'Compra por autorizar · ' + resumenTxt,
            resumen: `${persona().nombre} pide comprar ${resumenTxt} por ${A().cop(total)}. ${valor('acPara')}`,
            filas: filasCompraCorreo(lineas),
            total,
            proyecto: proyecto || '',
            enlace: '#/inventario/compras/' + id
          })];
      },
      alGuardar: () => borrador.borrar()
    });
    accion.menuCompra = optionsHtml(opsArtCompra(), NUEVO_ART);
    const reponer = otros?.slice(0, MAX_EXTRA).map(a => ({ a, cantidad: Math.max(1, num(a.maximo) - num(a.cantidad)) })) || [];
    if (reponer.length) { $('acProvSug').value = ''; agregarCompra(reponer); }
    if (faltantes) {
      agregarCompra(faltantes, true);
      $('acPara').value = recorta('Completar el pedido: ' + origen.paraQue, 140);
    }
    const leer = () => ({ lineas: filasCompra().map(leerCompra), para: valor('acPara'), proveedor: valor('acProvSug'), bodega: valor('f3BodCompra'), cotizaciones });
    const inicial = leer();
    const restaurar = d => {
      $('acExtra').replaceChildren();
      extrasN = 0;
      d.lineas.forEach((l, i) => llenarCompra(i ? masLinea(false) : -1, l));
      $('acPara').value = d.para;
      $('acProvSug').value = d.proveedor;
      $('f3BodCompra').value = d.bodega;
      cotizaciones = d.cotizaciones || [];
      pintarCotizaciones();
      cuentaCompra();
      ordenarArticulosCompra(d.bodega);
    };
    borrador = conectarBorrador(faltantes ? 'co-falta-' + solId : 'co', leer, restaurar, () => restaurar(inicial), () => valor('acProy'));
    accion.guardarBorrador = () => { cuentaCompra(); borrador.guardar(); };
    $('acCampos').oninput = e => {
      if (e.target.id === 'acQue' || e.target.dataset.lx === 'que') etiquetaQuitar(e.target.closest('.linea-extra'), e.target.value.trim());
      if (!e.target.closest('.f3-panel')) accion.guardarBorrador();
    };
    $('acCampos').onchange = e => {
      if (e.target.id === 'f3BodCompra') ordenarArticulosCompra(e.target.value);
      if (!e.target.closest('.f3-panel')) accion.guardarBorrador();
    };
    if ($('f3AgregarFin')) $('f3AgregarFin').onclick = () => masLinea();
    conectarPegar(() => valor('f3BodCompra'), ls => { if (!agregarCompra(ls, true)) return false; borrador.guardar(); return true; }, true);
    cuentaCompra();
    // Al escoger un artículo de bodega se llenan solos el nombre, la unidad, la categoría y el valor.
    // Con «Artículo nuevo» no se llena nada: se pregunta en qué bodega se va a crear.
    const verBodNuevo = () => { $('acBodNuevoBox').hidden = valor('acArt') !== NUEVO_ART; };
    $('acVa').addEventListener('change', () => { $('acArtBox').hidden = valor('acVa') !== 'si'; verBodNuevo(); if (valor('acVa') === 'si') llenarDelArticulo(); });
    $('acArt').addEventListener('change', () => { verBodNuevo(); llenarDelArticulo(); });
    function llenarDelArticulo() {
      const x = artPorId(valor('acArt')); if (!x) return;
      $('acQue').value = x.nombre; $('acUni').value = x.unidad; $('acCat').value = CATEGORIAS.includes(x.categoria) ? x.categoria : 'Otro';
      const n = Math.max(1, num(x.maximo) - num(x.cantidad)); $('acCant').value = n; $('acValor').value = num(x.costo) * n;
      if (!valor('acPara')) $('acPara').value = 'Reponer la bodega';
      if (!valor('acProvSug')) $('acProvSug').value = x.proveedor || '';
    }
    prepararCotizaciones();
    ordenarArticulosCompra(valor('f3BodCompra'));
  }
  function ordenarArticulosCompra(bod) {
    accion.menuCompra = optionsHtml(opsArtCompra(bod), NUEVO_ART);
    $('acCampos').querySelectorAll('#acArt, [data-lx="art"]').forEach(sel => {
      const id = sel.value;
      sel.innerHTML = accion.menuCompra;
      sel.value = id;
    });
  }
  function pintarCotizaciones() {
    $('acCotVer').innerHTML = cotizaciones.map((c, i) => '<img src="' + esH(c) + '" alt="Cotización ' + (i + 1) + '">').join('');
    $('acCotTxt').textContent = cotizaciones.length ? 'Cambiar fotos (' + cotizaciones.length + ')' : 'Adjuntar fotos de cotizaciones';
  }
  function prepararCotizaciones() {
    $('acCot').addEventListener('change', async e => {
      const fs = [...(e.target.files || [])].slice(0, 3); e.target.value = ''; if (!fs.length) return;
      $('acCotTxt').textContent = 'Preparando las fotos…';
      preparando++; if ($('acPrimario')) $('acPrimario').disabled = true;
      try {
        cotizaciones = await Promise.all(fs.map(f => leerFoto(f, 1000, 110000)));
        pintarCotizaciones(); $('acErr').hidden = true; accion.guardarBorrador?.();
      } catch (er) { cotizaciones = []; $('acCotVer').innerHTML = ''; $('acCotTxt').textContent = 'Adjuntar fotos de cotizaciones'; fallar(er.message === 'grande' ? 'Una foto es muy pesada. Toma otra más de cerca.' : 'Ese archivo no es una foto. Escoge imágenes.'); }
      finally { preparando = Math.max(0, preparando - 1); if (!preparando && !guardando && $('acPrimario')) $('acPrimario').disabled = false; }
    });
  }
  // Agregar o quitar artículos extra de una compra (hasta 5 en total).
  /** Una sola compra con todo lo agotado o bajo del mínimo (lo más urgente primero, hasta 100 artículos). */
  function pedirBajo() {
    const bajos = tareas().filter(t => t.tipo === 'pedir').map(t => t.art);
    if (!bajos.length) return null;
    const lote = bajos.slice(0, MAX_EXTRA + 1);
    pedirCompra(lote[0].id, 0, lote.slice(1));
    if (bajos.length > lote.length) A().toast(`Hay ${bajos.length} artículos por reponer: en esta compra van los ${lote.length} más urgentes. Después haces otra con el resto.`);
    return true;
  }
  function masLinea(avisar = true) {
    const cont = $('acExtra'); if (!cont) return;
    if (cont.querySelectorAll('.linea-extra').length >= MAX_EXTRA) { A().toast('Una compra lleva hasta 100 artículos.'); return; }
    const n = extrasN++;
    cont.insertAdjacentHTML('beforeend', filaExtra(n));
    if (avisar) { accion.guardarBorrador?.(); $(camposCompra(n).que).focus(); }
    return n;
  }
  function quitarCompraInicial() {
    const siguiente = filasCompra()[1];
    if (siguiente != null) {
      llenarCompra(-1, leerCompra(siguiente));
      quitarLinea(siguiente);
    } else {
      llenarCompra(-1, { va: 'no', art: NUEVO_ART, cant: 1, uni: 'unidades', cat: 'Otro', bod: bodegaNuevaDefecto() });
      accion.guardarBorrador();
      $('acQue').focus();
    }
  }
  function quitarLinea(n) { const f = document.querySelector(`#acExtra .linea-extra[data-n="${n}"]`); if (f) { f.remove(); accion.guardarBorrador?.(); $('f3Agregar').focus(); } }

  /** Último precio pagado por un artículo (el mismo artículo o el mismo nombre y unidad), para que quien autoriza compare.
      También cuenta lo comprado en compras de varias líneas: lo pagado se reparte entre las líneas según lo que valía cada una al pedirla. */
  function ultimoPrecio(l) {
    const nombre = normNom(l.que), uni = String(l.unidad || '');
    const hallados = [];
    D().compras.filter(c => ['comprado', 'recibido'].includes(c.estado) && num(c.valorReal) > 0).forEach(c => {
      const ls = lineasDe(c), suma = ls.reduce((x, y) => x + num(y.valor), 0), factor = suma > 0 ? num(c.valorReal) / suma : 1;
      ls.forEach(x => {
        if (!(num(x.cantidad) > 0)) return;
        const mismo = (l.articuloId && x.articuloId === l.articuloId) || (normNom(x.que) === nombre && (!uni || !x.unidad || String(x.unidad) === uni));
        if (mismo) hallados.push({ cada: Math.round(num(x.valor) * factor / num(x.cantidad)), proveedor: c.proveedor, fecha: c.fechaCompra });
      });
    });
    hallados.sort((x, y) => String(y.fecha).localeCompare(String(x.fecha)));
    return hallados[0] || null;
  }
  /** Todo lo que hay que saber de una compra antes de decidir: líneas con precio de cada uno, para qué, a quién, cotizaciones, bodega y último precio. */
  function detalleCompra(c, conMonto, tablaPropia) {
    const App = A(), cop = App.cop, lineas = lineasDe(c);
    const filas = lineas.map(l => {
      const a = l.articuloId ? artPorId(l.articuloId) : null, ult = ultimoPrecio(l), cada = num(l.cantidad) > 0 ? Math.round(num(l.valor) / num(l.cantidad)) : 0;
      const sube = ult && ult.cada > 0 && cada > ult.cada * 1.1;
      return `<tr><td><b>${esH(l.que)}</b>${bodegaLinea(l) ? `<span class="docs">${pillBod(bodegaLinea(l))}</span>` : ''}${a ? (a._hay ? '' : `<span class="meta">En bodega hay ${esH(cantTxt(a.cantidad, a.unidad))}</span>`) : esNueva(l) ? `<span class="meta">${esH(c.estado === 'recibido' ? `Artículo nuevo de la bodega de ${l.bodega}` : `Artículo nuevo: se crea en la bodega de ${l.bodega} al recibirla`)}</span>` : '<span class="meta">No va a bodega</span>'}${ult ? `<span class="meta${sube ? ' err-txt' : ''}">Último precio pagado: ${esH(cop(ult.cada))} c/u${ult.proveedor ? ' en ' + esH(ult.proveedor) : ''}${ult.fecha ? ', ' + esH(App.fechaCorta(ult.fecha)) : ''}${sube ? ' (ahora piden más)' : ''}</span>` : ''}</td>
        <td>${esH(cantTxt(l.cantidad, l.unidad))}</td><td>${esH(cop(cada))}</td><td>${esH(cop(l.valor))}</td></tr>`;
    }).join('');
    const cots = Array.isArray(c.cotizaciones) ? c.cotizaciones.filter(x => /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(typeof x === 'string' ? x : '')) : [];
    const tabla = `<table class="lineas-tabla"><thead><tr><th>Qué</th><th>Cantidad</th><th>Cada uno</th><th>Total</th></tr></thead><tbody>${filas}</tbody>
      <tfoot>
        <tr><td colspan="3"><b>Total declarado</b></td><td><b>${esH(cop(c.valorAprox))}</b></td></tr>
        <tr><td colspan="3"><b>Suma de las líneas</b></td><td><b>${esH(cop(totalLineas(c)))}</b></td></tr>
      </tfoot></table>`;
    return `${avisoTotal(c)}${tablaPropia || tabla}
      <dl class="datos"><dt>Pidió</dt><dd>${esH(c.pide)}${c.fechaPedido ? ' el ' + esH(App.fechaCorta(c.fechaPedido)) : ''}</dd><dt>Para qué</dt><dd>${esH(c.paraQue)}</dd>
        ${c.proveedorSug ? `<dt>A quién se le compra</dt><dd>${esH(c.proveedorSug)}</dd>` : ''}
        ${conMonto ? `<dt>Monto del Gerente</dt><dd>${esH(cop(App.montoGerente()))}: si la compra vale más de eso, también la autoriza el Gerente general</dd>` : ''}</dl>
      ${cots.length ? `<div class="field"><span class="lbl">Cotizaciones (${cots.length})</span><div class="cot-mini">${cots.map((x, i) => `<img src="${esH(x)}" alt="Cotización ${i + 1} de ${esH(c.que)}">`).join('')}</div></div>` : ''}`;
  }

  /** Lo autorizado, lo pagado y lo recibido de cada artículo, lado a lado, con las diferencias en rojo.
      Lo pagado se anota por toda la compra: por artículo se reparte según lo que valía cada uno al pedirlo. Lo recibido sale de los movimientos de bodega. */
  function cuadroCompra(c) {
    const App = A(), cop = App.cop, lineas = lineasDe(c), pagado = num(c.valorReal), recibida = c.estado === 'recibido';
    const suma = lineas.reduce((s, l) => s + num(l.valor), 0), factor = pagado > 0 && suma > 0 ? pagado / suma : 1;
    const movs = D().movimientos.filter(m => m.compraId === c.id && m.motivo === 'compra');
    const recepcion = new Map((c.recepcion || []).map(l => [l.i, l]));
    const aviso = txt => `<span class="err-txt">${window.ico('aviso')} ${esH(txt)}</span>`;
    let faltaron = 0;
    const filas = lineas.map((l, idx) => {
      const pag = lineas.length === 1 ? pagado : Math.round(num(l.valor) * factor);
      const mas = num(l.valor) > 0 && pag > num(l.valor) * 1.1;
      let rec;
      if (!recibida) rec = '<span class="meta">Falta recibir</span>';
      else if (!vaABodega(l)) rec = `<span class="meta">${recepcion.has(idx) ? esH(cantTxt(recepcion.get(idx).cantidad, l.unidad)) + ' · ' : ''}No va a bodega${c.entregadoA ? ': se entregó a ' + esH(c.entregadoA) : ''}</span>`;
      else if (!veMovs()) rec = '<span class="meta">—</span>';
      else {
        // Lo que llegó a otra bodega también cuenta: ese movimiento guarda el artículo pedido (lineaArticuloId).
        const delas = movsDeLinea(movs, l, idx);
        const llego = delas.reduce((s, m) => s + cantidadDeLinea(m, idx), 0), ped = bodegaLinea(l);
        const otras = Array.from(new Set(delas.map(bodegaMov).filter(b => b && b !== ped)));
        if (llego < num(l.cantidad)) faltaron++;
        rec = `${esH(cantTxt(llego, l.unidad))}${otras.length ? `<span class="meta">${esH('llegó a ' + otras.join(' y '))}</span>` : ''}${llego < num(l.cantidad) ? `<br>${aviso(`faltan ${num(l.cantidad) - llego}`)}` : ''}`;
      }
      return `<tr><td><b>${esH(l.que)}</b>${bodegaLinea(l) ? `<span class="docs">${pillBod(bodegaLinea(l))}</span>` : ''}</td><td>${esH(cantTxt(l.cantidad, l.unidad))}<span class="meta">${esH(cop(l.valor))}</span></td>
        <td>${esH(cop(pag))}${mas ? `<br>${aviso(`+${Math.round((pag / num(l.valor) - 1) * 100)} %`)}` : ''}</td><td>${rec}</td></tr>`;
    }).join('');
    const sobre = sobrecosto(c);
    return `<table class="lineas-tabla cuadro-compra"><thead><tr><th>Qué</th><th>Autorizado</th><th>Pagado</th><th>Recibido</th></tr></thead><tbody>${filas}</tbody>
      <tfoot><tr><td><b>Total aprox.</b></td><td><b>${esH(cop(totalLineas(c)))}</b></td><td><b>${esH(cop(c.valorReal))}</b>${sobre ? `<br>${aviso(`+${sobre.pct} %`)}` : ''}</td><td>${faltaron ? aviso(faltaron === 1 ? 'llegó menos en 1 artículo' : `llegó menos en ${faltaron} artículos`) : ''}</td></tr></tfoot></table>
      <p class="meta">Lo pagado se anota por toda la compra; por artículo se reparte según lo que valía cada uno al pedirlo.</p>`;
  }

  /** Orden de compra para mandar al proveedor. Se arma con los datos de la compra autorizada y se imprime solo ese documento
      (en el teléfono sale «Guardar como PDF»). El número es el código corto de la compra. */
  function imprimirOrden(c) {
    const App = A(), cop = App.cop, lineas = lineasDe(c);
    const numero = 'OC-' + String(c.id).replace(/^co-/i, '').slice(-6).toUpperCase();
    const provOrden = (c.proveedorId && provs().find(p => p.id === c.proveedorId)) || provPorNombre(c.proveedor || c.proveedorSug);
    const quien = [c.autorizaJefe, c.autoriza].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i);
    // Dónde se entrega: la bodega de cada línea. Si hay varias bodegas (o algo no va a bodega) cada línea dice la suya.
    const bods = bodegasCompra(c), variasBod = bods.length > 1 || (bods.length > 0 && lineas.some(l => !bodegaLinea(l)));
    const entregarEn = bods.length ? (bods.length === 1 ? 'Bodega de ' + bods[0] : 'Bodegas de ' + bods.join(', ')) : 'No va a bodega';
    const doc = `<article class="acta-doc" id="ordenDoc">
      <header class="acta-cab"><span class="acta-logo"><img src="iconos/logo-empresa.png" alt="Logo de la empresa" width="54" height="49"></span><b>ORDEN DE COMPRA</b><span class="acta-cod">Orden ${esH(numero)}<br>Código: FT-DEMO<br>Versión: 01</span></header>
      <dl class="acta-datos"><dt>FECHA:</dt><dd>${esH(App.fechaCorta(c.fechaCompra || App.hoyISO()))}</dd><dt>PEDIDA EL:</dt><dd>${esH(c.fechaPedido ? App.fechaCorta(c.fechaPedido) : '')}</dd>
        <dt>PROVEEDOR:</dt><dd>${esH(c.proveedor || c.proveedorSug || 'Por definir')}${provOrden && provOrden.nit ? esH(` (NIT ${provOrden.nit})`) : ''}</dd><dt>PARA:</dt><dd>${esH(c.paraQue || '')}</dd>
        <dt>ENTREGAR EN:</dt><dd>${esH(entregarEn)}</dd></dl>
      <table class="acta-tabla"><thead><tr><th>ARTÍCULO</th><th>CANTIDAD</th><th>UNIDAD</th><th>VALOR APROX.</th></tr></thead>
        <tbody>${lineas.map(l => `<tr class="llena"><td>${esH(l.que)}${variasBod ? esH(` (${bodegaLinea(l) || 'No va a bodega'})`) : ''}</td><td>${esH(String(num(l.cantidad)))}</td><td>${esH(num(l.cantidad) === 1 ? SINGULAR[l.unidad] || l.unidad || '' : l.unidad || '')}</td><td>${esH(cop(l.valor))}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="3"><b>TOTAL APROX.</b></td><td><b>${esH(cop(totalLineas(c)))}</b></td></tr></tfoot></table>
      <dl class="acta-datos"><dt>PIDIÓ:</dt><dd>${esH(c.pide || '')}</dd><dt>AUTORIZÓ:</dt><dd>${esH(quien.join(' y '))}</dd></dl>
      <p class="acta-pie">Orden ${esH(numero)} · Documento de prueba: no es una orden de compra real.</p>
    </article>`;
    const previo = document.getElementById('impresion'); if (previo) previo.remove();
    const cont = document.createElement('div'); cont.id = 'impresion'; cont.innerHTML = doc;
    document.body.appendChild(cont); document.body.classList.add('imprimiendo');
    const fin = () => { document.body.classList.remove('imprimiendo'); cont.remove(); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    try { window.print(); } catch (e) {}
    setTimeout(fin, 60000);
    return true;
  }

  const totalLineas = c => lineasDe(c).reduce((s, l) => s + Number(l.valor), 0);
  const cuadra = c => Number.isSafeInteger(c.valorAprox)
    && (!Array.isArray(c.lineas) || !c.lineas.length || (c.lineas.length <= LIMITE_LINEAS && c.lineas.length === lineasDe(c).length))
    && lineasDe(c).every(l => Number.isSafeInteger(l.valor) && l.valor >= 0) && totalLineas(c) === c.valorAprox;
  const avisoTotal = c => cuadra(c) ? '' : '<p class="err-txt" role="alert">El total no coincide con la suma de las líneas. Pide a Compras que revise la cotización.</p>';
  const puedeCotizar = c => hagoCompras() && responsable(c) && ['pedido', 'por-gerente', 'autorizado'].includes(c.estado);
  const sigueIgual = c => {
    const actual = D().compras.find(x => x.id === c.id);
    return actual && actual.estado === c.estado && historial(actual).length === historial(c).length;
  };
  function cotizar(c) {
    if (!puedeCotizar(c)) return;
    const lineas = lineasDe(c);
    cotizaciones = Array.isArray(c.cotizaciones) ? c.cotizaciones.slice() : [];
    abrirAccion({
      titulo: porCotizar(c) ? 'Cotizar' : 'Recotizar', sub: nombreProyecto(c),
      campos: (c.motivoDevolucion ? `<p class="err-txt">Devolución del proyecto · ${esH(c.motivoDevolucion)}</p>` : '') +
        campoProv('cotProv', 'Proveedor', c.proveedorSug, 'Escribe o escoge el proveedor', 80) +
        lineas.map((l, i) => `<div class="linea-extra">
          ${l.articuloId ? campoSel('cotArt' + i, 'Artículo de bodega', opsArt(''), l.articuloId) : campoTxt('cotQue' + i, 'Artículo', l.que, '', 100)}
          ${campoNum('cotValor' + i, 'Valor total en pesos · ' + esH(cantTxt(l.cantidad, l.unidad)), l.valor, 1)}</div>`).join('') +
        '<p><b id="cotTotal"></b></p><div class="field"><label class="btn foto-btn"><span data-ico="camara"></span><span id="acCotTxt">Adjuntar o cambiar cotizaciones (hasta 3 fotos)</span><input id="acCot" class="archivo-oculto" type="file" accept="image/*" multiple></label><div id="acCotVer" class="cot-mini"></div></div>',
      primario: 'Guardar cotización', icono: 'enviar', listo: 'Cotización guardada.',
      ops: () => {
        if (!puedeCotizar(c) || !sigueIgual(c)) return fallar('La compra cambió. Vuelve a abrirla.');
        const proveedorSug = valor('cotProv');
        if (proveedorSug.length < 2) return fallar('Escribe el proveedor.', 'cotProv');
        const nuevas = lineas.map((l, i) => {
          const a = l.articuloId && artPorId(valor('cotArt' + i));
          const articulo = l.articuloId ? a && a.id !== l.articuloId
            ? { que: a.nombre, articuloId: a.id, unidad: a.unidad, categoria: a.categoria, bodega: bodegaDe(a) } : {}
            : { que: valor('cotQue' + i) };
          return { ...l, ...articulo, valor: entero('cotValor' + i) };
        });
        const total = totalLineas({ lineas: nuevas });
        if (!Number.isSafeInteger(total) || nuevas.some(l => !l.que || !(l.valor > 0))) return fallar('Revisa el artículo y su valor en pesos en cada línea.');
        if (nuevas.some((l, i) => l.articuloId && nuevas.findIndex(x => x.articuloId === l.articuloId) !== i)) return fallar('Hay un artículo repetido.');
        const cambio = nuevas.some((l, i) => l.que !== lineas[i].que || l.articuloId !== lineas[i].articuloId);
        const confirmar = !c.lineas?.length || cambio || (nuevas.length > 5 && nuevas.some((l, i) => l.valor !== lineas[i].valor)) || c.confirmaCorreo !== responsable(c) || !(c.totalConfirmado > 0) || total * 10 > c.totalConfirmado * 11;
        const escalar = c.estado === 'autorizado' && total > c.valorAprox;
        const primero = nuevas[0], que = primero.que + (nuevas.length > 1 ? ' y ' + (nuevas.length - 1) + ' más' : '');
        const cambios = { estado: confirmar ? 'por-proyecto' : escalar ? 'pedido' : c.estado,
          que, articuloId: nuevas.length === 1 ? primero.articuloId || '' : '', unidad: nuevas.length === 1 ? primero.unidad : c.unidad,
          categoria: primero.categoria || c.categoria, lineas: nuevas, valorAprox: total, proveedorSug, cotizaciones: cotizaciones.slice(),
          motivoDevolucion: '', historial: paso(c, 'Cotizó ' + que + ' en ' + proveedorSug + ' por ' + A().cop(total)) };
        if (confirmar || escalar) Object.assign(cambios, { autoriza: '', autorizaJefe: '', autorizaCorreo: '' });
        if ((confirmar || escalar) && c.estado === 'autorizado' && c.pideGeneral) cambios.pideGeneral = false;
        if (confirmar) Object.assign(cambios, { confirmaCorreo: '', fechaConfirmacion: '', totalConfirmado: 0 });
        accion.listo = confirmar ? 'Cotización enviada al proyecto para confirmar.' : escalar ? 'Enviada para nueva autorización.' : 'Cotización actualizada.';
        return [['mezclar', 'compras', c.id, cambios], confirmar ? avisarProyecto(c, 'Por confirmar del proyecto', que + ' · ' + A().cop(total))
          : escalar ? aviso(ROL_DE[autorizadorDe({ ...c, ...cambios })], 'Compra por autorizar', que) : null,
          escalar && !confirmar ? avisoJefe({ ...c, ...cambios }) : null,
          confirmar ? correoCola({
            tipo: 'compra-por-confirmar',
            paraCorreo: responsable(c),
            asunto: 'Cotización por confirmar · ' + que,
            resumen: `${persona().nombre} cotizó ${que} en ${proveedorSug} por ${A().cop(total)}. Confirma o devuelve la cotización en la app.`,
            filas: filasCompraCorreo(nuevas),
            total,
            proyecto: c.proyecto ?? '',
            enlace: '#/inventario/compras/' + c.id
          }) : escalar ? correoCola({
            tipo: 'compra-por-autorizar',
            paraCorreo: autorizadorDe({ ...c, estado: 'pedido' }) === 'gerente' ? 'rol:gerente-general' : 'rol:coordcompras',
            asunto: 'Compra por autorizar · ' + que,
            resumen: `${persona().nombre} actualizó la cotización de ${que} a ${A().cop(total)} y requiere nueva autorización.`,
            filas: filasCompraCorreo(nuevas),
            total,
            proyecto: c.proyecto ?? '',
            enlace: '#/inventario/compras/' + c.id
          }) : null];
      }
    });
    const actualizar = () => {
      $('cotTotal').textContent = 'Total · ' + A().cop(lineas.reduce((s, l, i) => s + num(entero('cotValor' + i)), 0));
    };
    $('acCampos').oninput = actualizar;
    actualizar();
    prepararCotizaciones();
    $('acCotVer').innerHTML = cotizaciones.filter(x => /^data:image\/jpeg;base64,/.test(x)).map((x, i) => `<img src="${esH(x)}" alt="Cotización ${i + 1}">`).join('');
  }
  function revisarCotizacion(c, devolver = false) {
    const p = porCodigo(c.proyectoId), b = balanceProyecto(p), total = totalLineas(c);
    const saldo = p.presupuesto - b.gasto - total;
    abrirAccion({
      titulo: devolver ? 'Devolver cotización' : 'Por confirmar del proyecto', sub: rotulo(p),
      campos: detalleCompra(c) + '<div class="section-label">Gasto vs presupuesto</div>' + presupuestoProyecto(p, b) +
        (p.presupuesto ? `<p><b>${saldo < 0 ? 'Te pasarías por ' : 'Te quedarían '}${A().cop(Math.abs(saldo))}</b> con esta compra.</p>` : '') +
        (devolver ? campoTxt('cotMotivo', 'Motivo de la devolución', '', 'Qué debe revisar Compras', 200) : ''),
      primario: devolver ? 'Devolver a Compras' : 'Confirmar', secundario: devolver ? '' : 'Devolver',
      alSecundario: () => revisarCotizacion(c, true),
      listo: devolver ? 'Cotización devuelta a Compras.' : c.pideGeneral ? 'Cotización confirmada. Queda autorizada: la pidió el Gerente general.' : 'Cotización confirmada. Falta la autorización.',
      ops: () => {
        if (!porConfirmar(c) || !sigueIgual(c)) return fallar('La compra cambió. Vuelve a abrirla.');
        const motivo = valor('cotMotivo');
        if (devolver && !motivo) return fallar('Escribe qué debe revisar Compras.', 'cotMotivo');
        if (!devolver && !cuadra(c)) return fallar('El total no coincide con las líneas. Devuelve la cotización a Compras.');
        const gen = !devolver && c.pideGeneral === true;
        const texto = devolver ? 'Devolvió la cotización · ' + motivo : 'Confirmó la cotización por ' + A().cop(total) + (gen ? '. Queda autorizada: la pidió el Gerente general' : '');
        const dato = devolver ? { motivoDevolucion: motivo } : { confirmaCorreo: window.nube.correo(), fechaConfirmacion: ahora(), totalConfirmado: total };
        if (gen) Object.assign(dato, { autoriza: c.pide || '', autorizaCorreo: c.pideCorreo || '' });
        return [['mezclar', 'compras', c.id, { estado: gen ? 'autorizado' : 'pedido', ...dato, historial: paso(c, texto) }],
          aviso('compras', devolver ? 'Cotización devuelta' : gen ? 'Compra autorizada: hay que comprar' : 'Cotización confirmada', c.que + ' · ' + texto),
          devolver ? null : gen ? aviso('gerente', 'Tu compra quedó autorizada', `${persona().nombre} confirmó ${c.que} por ${A().cop(total)}.`, true)
            : aviso(ROL_DE[autorizadorDe(c)], 'Compra por autorizar', c.que + ' · ' + A().cop(total)),
          devolver || gen ? correoCompra({ ...c, ...dato, estado: gen ? 'autorizado' : 'pedido' }, gen ? 'compra-autorizada' : 'compra-para-cotizar') : avisoJefe(c),
          devolver ? correoCola({
            tipo: 'compra-devuelta',
            paraCorreo: correoDeQuienPidio(c),
            asunto: 'Cotización devuelta · ' + c.que,
            resumen: `${persona().nombre} devolvió la cotización de ${c.que}: ${motivo}.`,
            filas: filasCompraCorreo(lineasDe(c)),
            total: c.valorAprox,
            proyecto: c.proyecto ?? '',
            enlace: '#/inventario/compras/' + c.id
          }) : !gen ? correoCola({
            tipo: 'compra-por-autorizar',
            paraCorreo: autorizadorDe({ ...c, estado: 'pedido' }) === 'gerente' ? 'rol:gerente-general' : 'rol:coordcompras',
            asunto: 'Compra por autorizar · ' + c.que,
            resumen: `${persona().nombre} confirmó la cotización de ${c.que} por ${A().cop(total)}. Falta tu autorización.`,
            filas: filasCompraCorreo(lineasDe(c)),
            total,
            proyecto: c.proyecto ?? '',
            enlace: '#/inventario/compras/' + c.id
          }) : null];
      }
    });
  }

  function autorizar(c) {
    const App = A(), monto = App.montoGerente(), segundo = c.estado === 'por-gerente';
    // La Coordinadora pasa al Gerente general lo que vale MÁS del monto (lo que pidió ella siempre lo decide el Gerente general, y él decide directo).
    const pasaAlGerente = !segundo && !esGerenteGeneral() && primeraFirma() && c.valorAprox > monto;
    abrirAccion({
      titulo: segundo ? 'Autorizar compra (segundo paso)' : 'Autorizar compra', sub: `${c.que}: aprox. ${App.cop(c.valorAprox)}.${segundo ? ` Ya tiene la primera autorización${c.autorizaJefe ? ' (' + c.autorizaJefe + ')' : ''}.` : ''}`,
      campos: detalleCompra(c, true) + (pasaAlGerente ? `<div class="aviso warn"><span>Vale más de ${esH(App.cop(monto))}: al autorizarla pasa al Gerente general, que la autoriza después. Aún no se puede comprar.</span></div>` : ''),
      primario: pasaAlGerente ? 'Autorizar y pasar al Gerente general' : 'Autorizar', icono: 'check', secundario: 'Rechazar',
      bloqueo: () => !cuadra(c),
      listo: pasaAlGerente ? 'Listo: autorizada. Le llegó el aviso al Gerente general para el segundo paso.' : `Listo: compra autorizada. Le llegó el aviso a ${nombreRol('compras')} para comprarla.`,
      ops: () => {
        if (!sigueIgual(c)) return fallar('La compra cambió. Vuelve a abrirla.');
        if (esMiaLaCompra(c)) return fallar('No puedes autorizar una compra que pediste tú.');
        if (!cuadra(c)) return fallar('El total no coincide con las líneas. Pide a Compras que revise la cotización.');
        if (!puedoDecidir(c)) return fallar(`Esta compra la autoriza ${nombreAutorizador(c)}.`);
        if (pasaAlGerente) {
          return [['mezclar', 'compras', c.id, { estado: 'por-gerente', autorizaJefe: persona().nombre, autorizaCorreo: window.nube.correo(), historial: paso(c, `Autorizó y la pasó al Gerente general (vale ${App.cop(c.valorAprox)}, más de ${App.cop(monto)} decide él)`) }],
            aviso('gerente', 'Compra por autorizar (segundo paso)', `${persona().nombre} autorizó ${c.que} por ${App.cop(c.valorAprox)} y la pasa a tu decisión.`),
            correoCola({
              tipo: 'compra-por-gerente',
              paraCorreo: 'rol:gerente-general',
              asunto: 'Falta el Gerente · ' + c.que,
              resumen: `${persona().nombre} autorizó ${c.que} por ${App.cop(c.valorAprox)} (supera ${App.cop(monto)}) y pasa a tu decisión.`,
              filas: filasCompraCorreo(lineasDe(c)),
              total: c.valorAprox,
              proyecto: c.proyecto ?? '',
              enlace: '#/inventario/compras/' + c.id
            })];
        }
        const campos = { estado: 'autorizado', autoriza: persona().nombre, autorizaCorreo: window.nube.correo(), historial: paso(c, segundo ? 'El Gerente general autorizó la compra' : esGerenteGeneral() ? 'El Gerente general autorizó la compra' : 'Autorizó la compra') };
        if (!esGerenteGeneral() && primeraFirma() && !segundo) campos.autorizaJefe = persona().nombre;
        const avisaCoord = (segundo || esGerenteGeneral()) && c.pideRol !== 'coordcompras';
        return [['mezclar', 'compras', c.id, campos],
          correoCompra({ ...c, ...campos }, 'compra-autorizada'),
          segundo ? correoCompra({ ...c, ...campos }, 'compra-gerente-decidio') : null,
          aviso('compras', 'Compra autorizada: hay que comprar', `${persona().nombre} autorizó comprar ${cantTxt(c.cantidad, c.unidad)} de ${c.que}.`),
          c.pideRol !== 'compras' ? aviso(c.pideRol, 'Te autorizaron la compra', `${persona().nombre} autorizó tu compra de ${c.que}.`, ['gerente', 'coordcompras'].includes(c.pideRol), c.pideRol === 'asistente' ? sedeCompra(c) : '') : null,
          avisaCoord ? aviso('coordcompras', 'El Gerente general autorizó la compra', `${persona().nombre} autorizó ${c.que}.`) : null];
      },
      alSecundario: () => rechazar(c)
    });
  }
  function rechazar(c) {
    abrirAccion({
      titulo: 'Rechazar compra', sub: `${c.que}: ${cantTxt(c.cantidad, c.unidad)}, pedida por ${c.pide}.`,
      campos: campoTxt('acMotivo', 'Motivo (lo verá quien pidió)', '', 'Ej: ya hay en la otra bodega', 160),
      primario: 'Rechazar', listo: 'Listo: compra rechazada. Quien la pidió ya tiene el aviso.',
      ops: () => {
        if (!valor('acMotivo')) return fallar('Escribe el motivo.', 'acMotivo');
        if (esMiaLaCompra(c)) return fallar('No puedes decidir sobre una compra que pediste tú.');
        if (!puedoDecidir(c)) return fallar(`Esta compra la decide ${nombreAutorizador(c)}.`);
        const campos = { estado: 'rechazado', motivoRechazo: valor('acMotivo'), autoriza: persona().nombre, autorizaCorreo: window.nube.correo(), historial: paso(c, `Rechazó la compra: ${valor('acMotivo')}`) };
        return [['mezclar', 'compras', c.id, campos],
          c.estado === 'por-gerente' ? correoCompra({ ...c, ...campos }, 'compra-gerente-decidio') : null,
          aviso(c.pideRol, 'Rechazaron tu compra', `${c.que}: ${valor('acMotivo')}.`, ['gerente', 'coordcompras'].includes(c.pideRol), c.pideRol === 'asistente' ? sedeCompra(c) : ''),
          c.estado === 'por-gerente' && c.autorizaJefe ? aviso('coordcompras', 'El Gerente general rechazó la compra', `${c.que}: ${valor('acMotivo')}.`) : null,
          correoCola({
            tipo: 'compra-rechazada',
            paraCorreo: correoDeQuienPidio(c),
            asunto: 'Compra rechazada · ' + c.que,
            resumen: `${persona().nombre} rechazó tu compra de ${c.que}: ${valor('acMotivo')}.`,
            filas: filasCompraCorreo(lineasDe(c)),
            total: c.valorAprox,
            proyecto: c.proyecto ?? '',
            enlace: '#/inventario/compras/' + c.id
          })];
      }
    });
  }

  // Foto de la factura: se achica en el teléfono (máximo 1280 px, JPEG) y se guarda con la compra.
  let fotoFactura = '', fotoFacturaInfo = null;   // la foto de la factura y sus datos (cuándo, dónde, si se tomó en la app)
  const leerFoto = (...a) => window.UI.leerFoto(...a);
  /** ¿Esta compra fue autorizada por el Gerente general (en dos pasos, pedida por la Coordinadora o directamente por él)? */
  const autorizoGerente = c => Boolean(c && c.autoriza && (
    (c.autorizaJefe && c.autoriza !== c.autorizaJefe)
    || (c.autorizaCorreo && /^gerente[./@]/i.test(c.autorizaCorreo))
    || (c.autorizaCorreo && (D().usuarios || []).some(u => u.rol === 'gerente' && String(u.correo || '').toLowerCase() === String(c.autorizaCorreo).toLowerCase()))
    || (window.DEMO.PERSONAS || []).some(p => p.rol === 'gerente' && p.nombre === c.autoriza)
    || c.pideRol === 'gerente'
    || c.pideRol === 'coordcompras'
    || num(c.valorAprox) > A().montoGerente()
  ));
  function registrarCompra(c, sinAutorizacion) {
    const a = c && c.articuloId ? artPorId(c.articuloId) : null;
    const avisoPago = 'El pago pasa de lo autorizado. Vuelve a pedir autorización.';
    const lineas = c ? lineasDe(c) : [];
    const superaMonto = () => !sinAutorizacion && entero('acValor') > num(c.valorAprox);
    fotoFactura = ''; fotoFacturaInfo = null;
    abrirAccion({
      titulo: sinAutorizacion ? 'Registrar compra hecha sin autorización' : 'Registrar compra',
      sub: sinAutorizacion ? 'Para que quede el registro: el Coordinador de compras recibe el aviso y la compra se ve en rojo en el resumen.' : `${c.que}: ${cantTxt(c.cantidad, c.unidad)}, autorizada por ${c.autoriza || 'la Coordinadora'}.`,
      campos: (sinAutorizacion ? campoTxt('acQue', 'Qué se compró', '', 'Ej: garrafones de agua', 100) + `<div class="fields cols">${campoNum('acCant', 'Cantidad', 1, 1, 99999)}${campoSel('acUni', 'Unidad', UNIDADES.map(u => [u, u]), 'unidades')}</div>` + campoSel('acCat', 'Categoría', CATEGORIAS.map(x => [x, x]), 'Otro') + campoTxt('acPara', 'Para qué', '', 'Ej: para la reunión de hoy', 140) + elegirProyecto('acProy') + campoTxt('acQuien', 'Quién compró', '', 'Nombre', 60) : '') +
        campoProv('acProv', 'Proveedor', (c && (c.proveedor || c.proveedorSug)) || (a && a.proveedor) || '', 'Escribe o escoge de la lista', 80, 'Si no está en la lista, se agrega solo a Proveedores.') +
        campoNum('acValor', 'Valor pagado (pesos)', c ? c.valorAprox : '', 0, null, c ? `Autorizado: aprox. ${A().cop(c.valorAprox)}.` : '') +
        (sinAutorizacion ? '' : `<p id="acTopeGerente" class="err-txt" role="alert" hidden>${avisoPago}</p><div id="acAlza" hidden>${lineas.length > 1 ? lineas.map((l, i) => campoNum('alza' + i, 'Nuevo valor total · ' + l.que, l.valor, 1)).join('') : ''}</div>`) +
        `<div class="field"><span class="lbl">Foto de la factura</span><button type="button" class="btn foto-btn" id="acTomar"><span data-ico="camara"></span><span id="acFotoTxt">Tomar foto</span></button><button type="button" class="btn ghost small" id="acGaleriaBtn">Escoger de la galería</button><p class="meta">Una foto de la galería queda marcada «Foto de la galería: no se tomó en el momento».</p><input id="acFoto" class="archivo-oculto" type="file" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true"><input id="acGaleria" class="archivo-oculto" type="file" accept="image/*" tabindex="-1" aria-hidden="true"><img id="acFotoVer" class="factura-mini" alt="Foto de la factura" hidden></div>`,
      primario: 'Guardar compra', icono: 'check',
      listo: sinAutorizacion ? 'Listo: compra registrada. Quedó marcada sin autorización.' : `Listo: compra registrada. Le llegó el aviso a ${nombreRol('asistente')} para recibirla.`,
      ops: () => {
        const v = entero('acValor');
        if (sinAutorizacion && !valor('acQue')) return fallar('Escribe qué se compró.', 'acQue');
        if (sinAutorizacion && !(entero('acCant') > 0)) return fallar('Escribe una cantidad entera mayor que 0.', 'acCant');
        if (sinAutorizacion && !valor('acQuien')) return fallar('Escribe quién compró.', 'acQuien');
        if (valor('acProv').length < 2) return fallar('Escribe el proveedor.', 'acProv');
        if (!(v > 0)) return fallar('Escribe el valor pagado en pesos, sin puntos ni comas.', 'acValor');
        if (superaMonto()) {
          if (!sigueIgual(c)) return fallar('La compra cambió. Vuelve a abrirla.');
          const nuevas = lineas.map((l, i) => ({ ...l, valor: lineas.length === 1 ? v : entero('alza' + i) }));
          if (!Number.isSafeInteger(v) || nuevas.some(l => !(l.valor > 0)) || totalLineas({ lineas: nuevas }) !== v)
            return fallar('Revisa los valores de los artículos. Deben sumar el nuevo total.');
          const confirmar = responsable(c) && (porCotizar({ ...c, estado: 'pedido' }) || nuevas.length > 5 || !c.lineas?.length || v * 10 > c.totalConfirmado * 11);
          const cambios = { estado: confirmar ? 'por-proyecto' : 'pedido', valorAprox: v, lineas: nuevas,
            proveedorSug: valor('acProv'), cotizaciones: c.cotizaciones || [], motivoDevolucion: '',
            autoriza: '', autorizaCorreo: '', autorizaJefe: '', pideGeneral: false,
            historial: paso(c, 'Pidió nueva autorización por alza de ' + A().cop(c.valorAprox) + ' a ' + A().cop(v)) };
          if (confirmar) Object.assign(cambios, { confirmaCorreo: '', fechaConfirmacion: '', totalConfirmado: 0 });
          const actual = { ...c, ...cambios }, rol = autorizadorDe(actual);
          accion.listo = confirmar ? 'Enviada al proyecto para confirmar el nuevo precio.' : 'Enviada para nueva autorización.';
          return [['mezclar', 'compras', c.id, cambios],
            confirmar ? avisarProyecto(c, 'Por confirmar del proyecto', c.que) : aviso(ROL_DE[rol], 'Compra por autorizar', c.que),
            confirmar ? null : avisoJefe(actual),
            correoCola({ tipo: confirmar ? 'compra-por-confirmar' : 'compra-por-autorizar',
              paraCorreo: confirmar ? responsable(c) : rol === 'gerente' ? 'rol:gerente-general' : 'rol:coordcompras',
              asunto: 'Nuevo precio · ' + c.que, resumen: avisoPago, filas: filasCompraCorreo(nuevas),
              total: v, proyecto: c.proyecto || '', enlace: '#/inventario/compras/' + c.id })];
        }
        // Si el proveedor ya está en la lista (aunque cambie una mayúscula o una tilde) se usa ese; si no, se agrega a Proveedores en la misma escritura.
        const conocido = provPorNombre(valor('acProv')), provId = conocido ? conocido.id : window.nube.idNuevo('pv'), provNom = conocido ? conocido.nombre : valor('acProv');
        const opsProv = conocido ? [] : [['set', 'proveedores', provId, { nombre: provNom, nit: '', contacto: '', telefono: '', correo: '', nota: '', por: persona().nombre, porRol: persona().rol, en: A().hoyISO() }]];
        if (sinAutorizacion) {
          return [...opsProv, ['set', 'compras', window.nube.idNuevo('co'), { ...datosProyecto('acProy'), que: valor('acQue'), cantidad: entero('acCant'), unidad: valor('acUni'), categoria: valor('acCat'), valorAprox: v, paraQue: valor('acPara') || 'Sin dato',
            pide: valor('acQuien'), pideRol: persona().rol, autoriza: '', estado: 'sin-autorizar', proveedor: provNom, proveedorId: provId, valorReal: v, fechaPedido: A().hoyISO(), fechaCompra: A().hoyISO(), entregadoA: '', motivoRechazo: '', articuloId: '',
            factura: fotoFactura, ...window.UI.datosFoto(fotoFacturaInfo), revisada: false, historial: [{ fecha: ahora(), texto: `Registró una compra de ${valor('acQuien')} hecha sin autorización en ${provNom}`, por: persona().nombre }], ...misMarcas() }],
            avisarProyecto(datosProyecto('acProy'), 'Compra sin autorización', valor('acQue') + ' · ' + A().cop(v)),
            aviso('coordcompras', 'Compra sin autorización', `${valor('acQuien')} compró ${valor('acQue')} en ${provNom} (${A().cop(v)}) sin autorización.`),
            aviso('compras', 'Compra sin autorización', `${valor('acQuien')} compró ${valor('acQue')} (${A().cop(v)}) sin autorización.`)];
        }
        if (responsable(c) && (!c.confirmaCorreo || v * 10 > c.totalConfirmado * 11))
          return fallar('El proyecto debe confirmar el nuevo valor. Abre el detalle de la compra y toca «Recotizar».', 'acValor');
        return [...opsProv, ['mezclar', 'compras', c.id, { estado: 'comprado', proveedor: provNom, proveedorId: provId, valorReal: v, fechaCompra: A().hoyISO(), factura: fotoFactura || c.factura || '', ...(fotoFactura ? window.UI.datosFoto(fotoFacturaInfo) : {}), compradaPorCorreo: persona().correo, historial: paso(c, `Compró en ${provNom} por ${A().cop(v)}`) }],
          avisarProyecto(c, 'Ya se compró', c.que + ' · ' + A().cop(v)),
          aviso('asistente', 'Compra en camino: hay que recibirla', `${persona().nombre} compró ${cantTxt(c.cantidad, c.unidad)} de ${c.que} en ${provNom}. ${a || lineasDe(c).some(esNueva) ? 'Recíbela en bodega cuando llegue.' : `Cuando llegue, entrégala a ${c.pide}.`}`, false, sedeCompra(c)),
          c.pideRol !== 'asistente' ? aviso(c.pideRol, 'Ya se compró', `Se compró ${c.que} en ${provNom}.`) : null];
      }
    });
    // Mientras escribe, la app dice si ese proveedor ya existe o se va a agregar.
    const avisoProv = () => { const t = valor('acProv'), ay = $('acProvAy'); if (!ay) return; const k = provPorNombre(t); ay.textContent = t.length < 2 ? 'Si no está en la lista, se agrega solo a Proveedores.' : k ? `Es «${k.nombre}»${k.nit ? ', NIT ' + k.nit : ''}.` : `«${t}» es nuevo: se agrega a Proveedores al guardar.`; };
    $('acCampos').oninput = e => {
      if (e.target.id === 'acProv') avisoProv();
      if (e.target.id === 'acValor' && $('acTopeGerente')) {
        $('acTopeGerente').hidden = !superaMonto();
        $('acAlza').hidden = !superaMonto();
        $('acPrimario').textContent = superaMonto() ? 'Volver a pedir autorización' : 'Guardar compra';
        actualizarPrimario();
      }
    };
    avisoProv();
    // La foto llega de la cámara de la app (con sello) o, de respaldo, de un campo de archivo (la galería): esas quedan marcadas «No se tomó en la app».
    const verFactura = (dato, info) => { fotoFactura = dato; fotoFacturaInfo = window.UI.infoFoto(info); const ver = $('acFotoVer'); ver.src = dato; ver.hidden = false; $('acFotoTxt').textContent = 'Cambiar foto'; $('acErr').hidden = true; };
    const deArchivo = async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      $('acFotoTxt').textContent = 'Preparando la foto…';
      preparando++; if ($('acPrimario')) $('acPrimario').disabled = true;
      try { verFactura(await leerFoto(f, 1600, 350000), window.UI.infoArchivo(f)); }
      catch (er) { $('acFotoTxt').textContent = fotoFactura ? 'Cambiar foto' : 'Tomar foto'; fallar(er.message === 'grande' ? 'La foto es muy pesada. Toma otra más de cerca.' : 'Ese archivo no es una foto. Escoge una imagen.'); }
      finally { preparando = Math.max(0, preparando - 1); actualizarPrimario(); }
    };
    $('acFoto').addEventListener('change', deArchivo);
    $('acGaleria').addEventListener('change', deArchivo);
    $('acGaleriaBtn').addEventListener('click', () => $('acGaleria').click());
    $('acTomar').addEventListener('click', async () => {
      if (preparando) return;
      const que = String((c && c.que) || valor('acQue') || 'sin autorización').slice(0, 40);
      let r; try { r = await window.Camara.tomar({ titulo: 'Foto de la factura', contexto: 'Factura · ' + que, lado: 1600, maximo: 350000, respaldo: $('acFoto') }); } catch (er) { return fallar('No se pudo abrir la cámara. Intenta otra vez.'); }
      if (r && $('acFotoVer') && $('acFotoVer').isConnected) verFactura(r.foto, r.info);
    });
  }

  function recibir(c) { return lineasDe(c).length > 1 ? recibirVarios(c) : recibirUno(c); }
  /** Lo que entra de una o más líneas de compra que llegaron al MISMO artículo de la bodega `dest` (`partes`: { i (la línea), l, a, n, unit, motivo } en el orden de la compra): se suma a ese artículo
      (si no está, se crea allí con la misma unidad, categoría, costo y proveedor, como en el traslado) y deja UN solo movimiento (la regla no deja dos al mismo artículo en una escritura).
      El costo promedio se calcula línea por línea, en orden. Si alguna línea no era para `dest`, el movimiento guarda el artículo pedido de la primera de ellas (`lineaArticuloId`) y el porqué (`motivoBodega`).
      Devuelve { ops } o { error }. */
  const claveLlegada = (a, dest) => { const d = destinoLlegada(a, dest); return { d, clave: d.art ? d.art.id : `nuevo|${dest}|${normNom(a.nombre)}` }; };
  function entradaCompra(c, partes, dest, nota) {
    const a = partes[0].a, d = destinoLlegada(a, dest);
    if (d.error) return { error: d.error };
    if (partes.some(p => p.a.unidad !== a.unidad)) return { error: `Dos líneas con el nombre «${a.nombre}» llegan a ${dest} con distinta unidad (${a.unidad} y ${partes.find(p => p.a.unidad !== a.unidad).a.unidad}). Recíbelas en bodegas distintas o corrige la unidad.` };
    const total = partes.reduce((x, p) => x + p.n, 0), otras = partes.filter(p => dest !== (bodegaLinea(p.l) || bodegaDe(p.a)));
    const motivos = Array.from(new Set(otras.map(p => p.motivo).filter(Boolean)));
    // Cada unidad entra a lo que se pagó por ella y el costo de ese artículo pasa a ser el promedio (de lo que había allí y lo que entra, línea por línea).
    let hay = d.art ? num(d.art.cantidad) : 0, costo = d.art ? num(d.art.costo) : 0;
    const pagoTotal = partes.reduce((x, p) => x + p.n * p.unit, 0);
    partes.forEach(p => { costo = promedio(hay, costo, p.n, p.unit); hay += p.n; });
    const unit = Math.round(pagoTotal / total);
    const base = { proyectoId: c.proyectoId || '', proyecto: c.proyecto || '', tipo: 'entrada', motivo: 'compra', cantidad: total, persona: c.proveedor || '', nota, compraId: c.id };
    // Si lo pedido es un artículo nuevo (sin id) no hay `lineaArticuloId`: el movimiento dice para qué bodega se pidió (`bodegaPedida`).
    const extra = Object.assign(otras.length ? Object.assign(otras[0].a.id ? { lineaArticuloId: otras[0].a.id } : { bodegaPedida: bodegaLinea(otras[0].l) }, { motivoBodega: recorta(motivos.join('; '), 160) }) : {},
      partes.length > 1 || partes.some(p => p.a._nuevo) ? { partes: partes.map(p => ({ i: p.i, cantidad: p.n })) } : {});   // qué línea de la compra puso cuánto (para el cuadro de la compra); en un artículo nuevo siempre
    if (d.art) {
      const t = d.art;
      return { creado: false, ops: mover(t, total, Object.assign({ costoUnit: unit, costoNuevo: costo, articuloId: t.id, articulo: t.nombre, saldo: num(t.cantidad) + total }, base, extra)) };
    }
    const id = window.nube.idNuevo('ar'), movId = window.nube.idNuevo('mo');
    const codigoAlla = a.codigo && !articulos().some(x => x.codigo === a.codigo && bodegaDe(x) === dest) ? a.codigo : '';
    return { creado: true, ops: [['set', 'articulos', id, { nombre: a.nombre, codigo: codigoAlla, categoria: a.categoria, unidad: a.unidad, cantidad: total, ultimoMov: movId, minimo: num(a.minimo), maximo: num(a.maximo), ubicacion: '', costo, proveedor: a.proveedor || '', bodega: dest }],
      movimiento(Object.assign({ bodega: dest, costoUnit: unit, articuloId: id, articulo: a.nombre, saldo: total }, base, extra), movId)] };
  }
  /** «Llegó a la bodega»: la pedida por defecto; si es otra, aparece el porqué y se dice qué pasará allí (se suma al artículo que ya está o se crea). */
  const campoLlegada = (idSel, idBox, idMotivo, etiqueta, a, ped) => campoSel(idSel, etiqueta, BODEGAS.map(b => [b, b + (b === ped ? ' (la pedida)' : '')]), ped)
    + `<span class="meta" id="${idSel}Ay"></span><div id="${idBox}" hidden>${campoTxt(idMotivo, esH('¿Por qué llegó a otra bodega?'), '', 'Ej: en ' + ped + ' ya no se necesita', 160)}<span class="meta">Lo verá quien pidió y queda en el registro.</span></div>`;
  /** Compra con varios artículos: se anota cuánto llegó de cada uno y a qué bodega; lo que va a bodega se suma solo. */
  function recibirVarios(c) {
    const lineas = lineasDe(c), guardados = new Map((c.recepcion || []).map(l => [l.i, l]));
    if (lineas.some(l => l.articuloId && !artPorId(l.articuloId))) { A().toast('Un artículo de esta compra ya no existe en bodega.'); return; }
    const hayFuera = lineas.some(l => !vaABodega(l));
    const peds = lineas.map(l => (vaABodega(l) ? bodegaLinea(l) || bodegaDe(artDeLinea(l, c)) : ''));
    abrirAccion({
      titulo: 'Recibir la compra', sub: `${c.que}: comprada en ${c.proveedor || 'el proveedor'}. Escribe cuánto llegó de cada artículo y a qué bodega.`,
      campos: lineas.map((l, i) => guardados.has(i) ? '<p class="meta">' + esH(l.que + ' · Ya guardado: ' + cantTxt(guardados.get(i).cantidad, l.unidad)) + '</p>' : campoNum('rl' + i, esH(`Llegó: ${l.que} (${cantTxt(l.cantidad, l.unidad)} en la compra)`), num(l.cantidad), 0, 99999, l.articuloId ? 'Se suma a la bodega.' : esNueva(l) ? 'Artículo nuevo: se crea en la bodega.' : 'No va a bodega.')
        + (vaABodega(l) ? campoLlegada('rb' + i, 'rbBox' + i, 'rm' + i, esH(`Llegó a la bodega: ${l.que}`), artDeLinea(l, c), peds[i]) : '')).join('') +
        (hayFuera ? campoTxt('acQuien', 'A quién se entregó lo que no va a bodega', c.pide, '', 60) : '') + campoTxt('acNota', 'Nota (opcional)', '', 'Ej: llegaron en buen estado', 160),
      primario: 'Recibir la compra', icono: 'caja', listo: 'Listo: compra recibida. Lo que va a bodega ya se sumó.',
      ops: () => {
        const llegaron = lineas.map((l, i) => guardados.get(i)?.cantidad ?? entero('rl' + i));
        if (llegaron.some(n => !(n >= 0))) return fallar('Escribe un número entero (0 o más) en cada artículo.');
        // Si en ninguna línea llegó nada, no se cierra la compra: seguiría «Falta recibir» en vez de quedar como recibida sin nada.
        if (llegaron.every(n => n === 0)) return fallar('No puedes cerrar la compra con 0 en todos los artículos. Si todavía no llegó nada, cierra esta hoja y vuelve cuando llegue.', 'rl0');
        // Llegó MÁS de lo comprado: se avisa y hay que confirmar tocando otra vez el botón (con los mismos números).
        const masQue = lineas.map((l, i) => (llegaron[i] > num(l.cantidad) ? `${l.que}: llegaron ${llegaron[i]} y se compraron ${num(l.cantidad)}` : '')).filter(Boolean), firmaMas = JSON.stringify(llegaron);
        if (masQue.length && accion.excesoOk !== firmaMas) { accion.excesoOk = firmaMas; return fallar(`Llegó más de lo comprado (${masQue.join('; ')}). Si es correcto, toca otra vez «Recibir la compra» para confirmar; si no, corrige el número.`, 'rl0'); }
        if (hayFuera && !valor('acQuien')) return fallar('Escribe a quién se entregó lo que no va a bodega.', 'acQuien');
        // A qué bodega llegó cada línea (y el porqué si no es la pedida); solo lo que llegó de verdad (más de 0) lo pide.
        for (let i = 0; i < lineas.length; i++) {
          if (guardados.has(i) || !vaABodega(lineas[i]) || !(llegaron[i] > 0)) continue;
          const dest = valor('rb' + i);
          if (!BODEGAS.includes(dest)) return fallar('Escoge a qué bodega llegó cada artículo.', 'rb' + i);
          if (dest !== peds[i] && valor('rm' + i).length < 5) return fallar(`Escribe por qué «${lineas[i].que}» llegó a otra bodega (lo verá quien pidió y queda en el registro).`, 'rm' + i);
        }
        const ops = [], lotesRecepcion = [], faltan = [], donde = [], llegoA = [], creados = [], grupos = new Map();
        // Lo pagado se reparte entre las líneas en proporción a lo que valía cada una al pedirla; cada unidad entra a ese precio.
        const suma = lineas.reduce((s, l) => s + num(l.valor), 0), pagado = num(c.valorReal), factor = pagado > 0 && suma > 0 ? pagado / suma : 1;
        // Las líneas que llegan al MISMO artículo de una bodega se juntan en una sola entrada (un solo movimiento por artículo).
        for (let i = 0; i < lineas.length; i++) {
          const l = lineas[i], n = llegaron[i], a = artDeLinea(l, c);
          if (n < num(l.cantidad)) faltan.push(`${l.que}: ${n} de ${num(l.cantidad)}`);
          if (guardados.has(i) || !a || n === 0) continue;
          const dest = valor('rb' + i), otra = dest !== peds[i], motivoBod = otra ? valor('rm' + i) : '';
          const unit = num(l.valor) > 0 && num(l.cantidad) > 0 ? Math.round(num(l.valor) * factor / num(l.cantidad)) : num(a.costo);
          const k = claveLlegada(a, dest).clave;
          if (!grupos.has(k)) grupos.set(k, { dest, i, partes: [] });
          grupos.get(k).partes.push({ i, l, a, n, unit, motivo: motivoBod });
          if (!llegoA.includes(dest)) llegoA.push(dest);
          if (otra) donde.push({ que: l.que, dest, ped: peds[i], motivo: motivoBod });
        }
        for (const g of grupos.values()) {
          const detalle = g.partes.length > 1 ? 'Junta ' + g.partes.map(p => `${p.l.que} (${p.n})`).join(' + ') : '';
          const r = entradaCompra(c, g.partes, g.dest, [valor('acNota'), ...g.partes.filter(p => p.n < num(p.l.cantidad)).map(p => g.partes.length > 1 ? `${p.l.que}: llegaron ${p.n} de ${num(p.l.cantidad)}` : `Llegaron ${p.n} de ${num(p.l.cantidad)}`), detalle].filter(Boolean).join('. '));
          if (r.error) return fallar(r.error, 'rb' + g.i);
          ops.push(...r.ops);
          lotesRecepcion.push({ ops: r.ops, partes: g.partes.map(p => ({ i: p.i, cantidad: p.n, bodega: g.dest })) });
          const nuevos = g.partes.filter(p => p.a._nuevo);
          if (r.creado && nuevos.length) creados.push(`Artículo nuevo creado en la bodega de ${g.dest}: ${nuevos.map(p => p.l.que).join(', ')}`);
        }
        const nota = [valor('acNota'), faltan.length ? 'Llegó menos: ' + faltan.join('; ') : '', ...creados, ...donde.map(o => `${o.que} llegó a ${o.dest} (se pidió para ${o.ped}): ${sinPunto(o.motivo)}`)].filter(Boolean).join('. ');
        const aBod = llegoA.length ? ` a ${llegoA.length > 1 ? 'las bodegas' : 'la bodega'} de ${llegoA.join(' y ')}` : '';
        const recepcion = lineas.map((l, i) => ({ i, cantidad: llegaron[i], bodega: guardados.get(i)?.bodega || (llegaron[i] && vaABodega(l) ? valor('rb' + i) : '') }));
        const cierre = ['mezclar', 'compras', c.id, { estado: 'recibido', recepcion, entregadoA: hayFuera ? valor('acQuien') : '', historial: paso(c, 'Recibida' + (nota ? '. ' + nota : '')) }];
        if (lineas.length > 5) accion.ejecutar = () => guardarRecepcion(c, lotesRecepcion, cierre);
        return (accion.ejecutar ? [] : [cierre, ...ops]).concat(
          [avisarProyecto(c, 'Compra recibida', c.que), c.pideRol !== 'asistente' ? aviso(c.pideRol, 'Llegó tu compra', recorta(`${c.que} ya llegó${aBod}.${creados.length ? ' ' + creados.map(x => sinPunto(x) + '.').join(' ') : ''}${donde.length ? ' ' + donde.map(o => `${o.que} se pidió para ${o.ped}: ${sinPunto(o.motivo)}.`).join(' ') : ''}`, 780)) : null],
          faltan.length ? [aviso('coordcompras', 'Llegó menos de lo comprado', `${c.que}. ${faltan.join('; ')}.`), autorizoGerente(c) ? aviso('gerente', 'Llegó menos de lo comprado', `${c.que}. ${faltan.join('; ')}.`) : null] : []);
      }
    });
    // Al escoger otra bodega para una línea, aparece su porqué y se dice qué pasará allí.
    lineas.forEach((l, i) => {
      const sel = $('rb' + i); if (!sel) return;
      const a = artDeLinea(l, c), mostrar = () => {
        const dest = sel.value, otra = dest !== peds[i], d = otra || a._nuevo ? destinoLlegada(a, dest) : { art: a };
        $('rbBox' + i).hidden = !otra;
        $('rb' + i + 'Ay').textContent = !otra && !a._nuevo ? '' : d.error ? d.error : d.art ? `En ${dest} ya hay ${cantTxt(d.art.cantidad, d.art.unidad)}: se le suma lo que llegó.` : `En ${dest} todavía no está este artículo: se crea allí.`;
      };
      sel.addEventListener('change', mostrar);
      if (a._nuevo) mostrar();
    });
  }
  async function guardarRecepcion(c, grupos, cierre) {
    const recepcion = (c.recepcion || []).slice(), control = { col: 'compras', id: c.id, estado: 'comprado', avance: c.avance || 0 };
    let hechos = 0;
    try {
      for (let i = 0; i < grupos.length; i += LOTE_INVENTARIO_F3) {
        const lote = grupos.slice(i, i + LOTE_INVENTARIO_F3);
        recepcion.push(...lote.flatMap(g => g.partes));
        await guardarEscrituras(lote.flatMap(g => g.ops).concat([
          ['mezclar', 'compras', c.id, { avance: control.avance + 1, recepcion: recepcion.slice() }]
        ]), 5, control);
        control.avance++;
        hechos++;
      }
      await guardarEscrituras([cierre], 5, control);
    } catch (e) { e.hechos = hechos; throw e; }
  }
  function recibirUno(c) {
    const l = lineasDe(c)[0], a = artDeLinea(l, c) || (c.articuloId ? artPorId(c.articuloId) : null);
    if (c.articuloId && !a) { A().toast('Ese artículo ya no existe en bodega.'); return; }
    const ped = a ? bodegaLinea(l) || bodegaDe(a) : '';
    abrirAccion({
      titulo: a ? 'Recibir en bodega' : 'Marcar como recibida',
      sub: a ? `${c.que}: compradas ${cantTxt(c.cantidad, c.unidad)} en ${c.proveedor || 'el proveedor'}, para la bodega de ${ped}. ${a._nuevo ? 'Es un artículo nuevo: se crea al recibirlo.' : `Ahora hay ${cantTxt(a.cantidad, a.unidad)}.`}` : `${c.que}: no va a bodega. Se entrega a ${c.pide}.`,
      campos: (a ? campoNum('acCant', `Cantidad que llegó (${esH(a.unidad)})`, c.cantidad, 1, 99999, 'Si llegó menos de lo comprado, escribe lo que llegó.') + campoLlegada('acBodLlego', 'acMotivoBodBox', 'acMotivoBod', 'Llegó a la bodega', a, ped)
        : campoTxt('acQuien', 'A quién se entregó', c.pide, '', 60)) + campoTxt('acNota', 'Nota (opcional)', '', 'Ej: llegaron en buen estado', 160),
      primario: a ? 'Recibir en bodega' : 'Marcar como recibida', icono: 'caja', listo: a ? 'Listo: recibido en bodega. La cantidad ya se sumó.' : 'Listo: compra recibida y entregada.',
      ops: () => {
        if (!a) {
          if (!valor('acQuien')) return fallar('Escribe a quién se entregó.', 'acQuien');
          return [['mezclar', 'compras', c.id, { estado: 'recibido', entregadoA: valor('acQuien'), historial: paso(c, `Entregado a ${valor('acQuien')}${valor('acNota') ? '. ' + valor('acNota') : ''}`) }],
            avisarProyecto(c, 'Compra recibida', c.que),
            aviso(c.pideRol, 'Llegó tu compra', `${c.que} ya llegó y se entregó a ${valor('acQuien')}.`)];
        }
        const act = (a.id && artPorId(a.id)) || a, n = entero('acCant'), dest = valor('acBodLlego') || ped, otra = dest !== ped, motivoBod = valor('acMotivoBod');
        if (!(n > 0)) return fallar('Escribe una cantidad entera mayor que 0.', 'acCant');
        if (n > num(c.cantidad) && accion.excesoOk !== n) { accion.excesoOk = n; return fallar(`Llegó más de lo comprado: escribiste ${n} y se compraron ${num(c.cantidad)}. Si es correcto, toca otra vez «Recibir en bodega» para confirmar; si no, corrige el número.`, 'acCant'); }
        if (!BODEGAS.includes(dest)) return fallar('Escoge a qué bodega llegó.', 'acBodLlego');
        if (otra && motivoBod.length < 5) return fallar('Escribe por qué llegó a otra bodega (lo verá quien pidió y queda en el registro).', 'acMotivoBod');
        // Cada unidad entra a lo que se pagó por ella (total pagado ÷ cantidad comprada) y el costo del artículo que recibe pasa a ser el promedio.
        const unit = num(c.valorReal) > 0 && num(c.cantidad) > 0 ? Math.round(num(c.valorReal) / num(c.cantidad)) : num(act.costo);
        const nota = [valor('acNota'), n < num(c.cantidad) ? `Llegaron ${n} de ${num(c.cantidad)}` : ''].filter(Boolean).join('. ');
        const r = entradaCompra(c, [{ i: 0, l, a: act, n, unit, motivo: otra ? motivoBod : '' }], dest, nota);
        if (r.error) return fallar(r.error, 'acBodLlego');
        const nuevoCreado = a._nuevo && r.creado;
        accion.listo = otra ? `Listo: recibido en la bodega de ${dest}. La cantidad ya se sumó allí.` : 'Listo: recibido en bodega. La cantidad ya se sumó.';
        return [
          ['mezclar', 'compras', c.id, { estado: 'recibido', historial: paso(c, `${nuevoCreado ? `Artículo nuevo creado en la bodega de ${dest}` : 'Recibido en bodega'}: ${cantTxt(n, a.unidad)}${otra ? `. Llegó a ${dest} (se pidió para ${ped}): ${sinPunto(motivoBod)}` : ''}${nota ? '. ' + nota : ''}`) }],
          ...r.ops,
          avisarProyecto(c, 'Compra recibida', c.que),
          c.pideRol !== 'asistente' ? aviso(c.pideRol, 'Llegó tu compra', recorta(`${c.que} ya está en la bodega de ${dest}${nuevoCreado ? ' (artículo nuevo creado)' : ''}${otra ? ` (se pidió para ${ped}). ${sinPunto(motivoBod)}.` : '.'}`, 780)) : null,
          n < num(c.cantidad) ? aviso('coordcompras', 'Llegó menos de lo comprado', `${c.que}: llegaron ${n} de ${num(c.cantidad)}.`) : null,
          n < num(c.cantidad) && autorizoGerente(c) ? aviso('gerente', 'Llegó menos de lo comprado', `${c.que}: llegaron ${n} de ${num(c.cantidad)}.`) : null
        ];
      }
    });
    if (a) {
      const sel = $('acBodLlego');
      const mostrar = () => {
        const dest = sel.value, otra = dest !== ped, d = otra || a._nuevo ? destinoLlegada(a, dest) : { art: a };
        $('acMotivoBodBox').hidden = !otra;
        $('acBodLlegoAy').textContent = !otra && !a._nuevo ? '' : d.error ? d.error : d.art ? `En ${dest} ya hay ${cantTxt(d.art.cantidad, d.art.unidad)}: se le suma lo que llegó.` : `En ${dest} todavía no está este artículo: se crea allí.`;
      };
      sel.addEventListener('change', mostrar);
      if (a._nuevo) mostrar();
    }
  }
  function marcarRevisada(c) {
    abrirAccion({
      titulo: 'Marcar como revisada', sub: `${c.que}: ${A().cop(c.valorReal || c.valorAprox)}, compró ${c.pide} sin autorización.`,
      campos: campoTxt('acNota', 'Qué se habló (opcional)', '', 'Ej: hablé con Andrés, fue una urgencia', 160),
      primario: 'Marcar como revisada', icono: 'check', listo: 'Listo: compra revisada. Sigue contando en el resumen del mes.',
      ops: () => [['mezclar', 'compras', c.id, { revisada: true, revisadaPorCorreo: window.nube.correo(), historial: paso(c, 'Revisó la compra sin autorización' + (valor('acNota') ? ': ' + valor('acNota') : '')) }]]
    });
  }

  function verCompra(c) {
    c = A().detallePersona(c);
    if (porConfirmar(c)) return revisarCotizacion(c);
    const App = A(), e = estadoCompra(c) || ['Sin estado', 'none'], sobre = sobrecosto(c);
    const botones = [];
    if (puedeCotizar(c)) botones.push(boton('cotizar', porCotizar(c) ? 'Cotizar' : 'Recotizar', 'carrito', ` data-id="${esH(c.id)}"`, 'primary small'));
    if (puedoDecidir(c)) botones.push(boton('autorizar', 'Autorizar', 'check', ` data-id="${esH(c.id)}"`, 'primary small'), boton('rechazar', 'Rechazar', '', ` data-id="${esH(c.id)}"`, 'ghost small'));
    if (c.estado === 'autorizado' && puedoHacer('compras')) botones.push(boton('comprar', 'Registrar compra', 'carrito', ` data-id="${esH(c.id)}"`, 'primary small'));
    if (['autorizado', 'comprado', 'recibido'].includes(c.estado)) botones.push(boton('imprimirorden', 'Orden de compra (imprimir o PDF)', 'pdf', ` data-id="${esH(c.id)}"`, 'small'));
    if (c.estado === 'comprado' && puedoRecibir(c)) botones.push(boton('recibir', textoRecibir(c), 'caja', ` data-id="${esH(c.id)}"`, 'primary small'));
    if (c.estado === 'sin-autorizar' && !c.revisada && puedoHacer('coordina')) botones.push(boton('revisada', 'Marcar como revisada', 'check', ` data-id="${esH(c.id)}"`, 'small'));
    const hist = historial(c).sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)));
    const solDe = c.solicitudId ? D().solicitudes.find(x => x.id === c.solicitudId) || null : null;
    // Lo que entró a bodega con esta compra (quien no ve los movimientos de la bodega no lo ve): cada uno con su bodega y, si llegó a otra, por qué.
    const movsC = veMovs() ? D().movimientos.filter(m => m.compraId === c.id).sort((x, y) => String(x.fecha).localeCompare(String(y.fecha))) : [];
    const htmlMovs = movsC.length ? `<div class="section-label">Lo que entró a bodega</div><ol class="linea">${movsC.map(m => {
      const mia = bodegaMov(m), ped = bodegaPedidaMov(m);
      return `<li><b>${esH(signoMov(m) + ' · ' + m.articulo)}</b><span class="meta">${esH([`quedan ${num(m.saldo)}`, ped && ped !== mia ? `se pidió para ${ped}` : '', m.motivoBodega ? `por qué llegó a otra bodega: ${m.motivoBodega}` : '', `${m.por} ${App.hace(m.fecha)}`].filter(Boolean).join(' · '))}</span>${mia ? `<span class="docs">${pillBod(mia)}</span>` : ''}</li>`;
    }).join('')}</ol>` : '';
    if (solDe) botones.push(boton('versol', 'Ver el pedido', '', ` data-id="${esH(solDe.id)}"`, 'ghost small'));
    abrirAccion({
      titulo: c.que, sub: `${lineasDe(c).length > 1 ? lineasDe(c).length + ' artículos' : cantTxt(c.cantidad, c.unidad)} · ${c.categoria}`,
      campos: `<div class="row">${App.pill(e[0], e[1])}${esPorAutorizar(c) ? App.pill('Le toca a ' + nombreAutorizador(c), 'none', 'persona') : ''}${sobre ? App.pill(`Pagó ${sobre.pct} % más de lo autorizado`, 's-peligro', 'aviso') : ''}${c.pideRol === 'gerente' ? App.pill('La pidió el Gerente', 's-pend', 'info') : ''}</div>
        ${detalleCompra(c, esPorAutorizar(c), ['comprado', 'recibido'].includes(c.estado) && num(c.valorReal) > 0 ? cuadroCompra(c) : '')}
        <dl class="datos">
          ${c.proyecto ? `<dt>Proyecto</dt><dd>${esH(c.proyecto)}</dd>` : ''}
          ${num(c.valorReal) ? `<dt>Pagado</dt><dd>${esH(App.cop(c.valorReal))}${sobre ? ' (' + esH(String(sobre.pct)) + ' % más)' : ''}</dd>` : ''}
          ${c.autorizaJefe ? `<dt>Primero autorizó</dt><dd>${esH(c.autorizaJefe)}</dd>` : ''}
          ${c.autoriza ? `<dt>${esPorAutorizar(c) ? 'Autoriza' : 'Decidió'}</dt><dd>${esH(c.autoriza)}</dd>` : ''}
          ${c.proveedor ? `<dt>Proveedor</dt><dd>${esH(c.proveedor)}${c.fechaCompra ? ', ' + esH(App.fechaCorta(c.fechaCompra)) : ''}</dd>` : ''}
          ${c.motivoRechazo ? `<dt>Motivo</dt><dd>${esH(c.motivoRechazo)}</dd>` : ''}
          ${c.entregadoA ? `<dt>Entregado a</dt><dd>${esH(c.entregadoA)}</dd>` : ''}
          ${c.solicitudId ? `<dt>Salió del pedido</dt><dd>${solDe ? esH(`${solDe.pide} pidió ${cantTxt(solDe.cantidad, (artPorId(solDe.articuloId) || {}).unidad)} de ${solDe.articulo} (${App.hace(solDe.fecha)})`) : 'Un pedido de material'}</dd>` : ''}
        </dl>
        ${htmlMovs}
        ${/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(typeof c.factura === 'string' ? c.factura : '') ? `<div class="field"><span class="lbl">Foto de la factura</span><img class="factura" src="${esH(c.factura)}" alt="Foto de la factura de ${esH(c.que)}"></div>` : ''}
        ${botones.length ? `<div class="tarea-pie">${botones.join('')}</div>` : ''}
        <div class="section-label">Cómo va</div>
        <ol class="linea">${hist.length ? hist.map(h => `<li><b>${esH(h.texto)}</b><span class="meta">${esH(h.por)} · ${esH(App.hace(h.fecha))}</span></li>`).join('') : '<li><span class="meta">Sin historial.</span></li>'}</ol>`
    });
  }

  /* ---------- proveedores: ficha, agregar, editar y borrar ---------- */
  function verProv(p) {
    const App = A(), st = statsProv(p), precios = preciosProv(st.cs);
    const botones = [];
    if (gestionaProv()) botones.push(boton('editprov', 'Editar', 'lapiz', ` data-id="${esH(p.id)}"`));
    const cambio = x => { if (!x.previo) return '<span class="meta">Una sola compra</span>'; const pct = Math.round((x.cada / x.previo - 1) * 100);
      return pct > 0 ? `<span class="err-txt">Subió ${pct} %</span><span class="meta">antes ${esH(App.cop(x.previo))}</span>` : pct < 0 ? `<span>Bajó ${-pct} %</span><span class="meta">antes ${esH(App.cop(x.previo))}</span>` : `<span class="meta">Igual que antes</span>`; };
    abrirAccion({
      titulo: p.nombre, sub: p.nit ? 'Proveedor' : 'Proveedor · sin NIT anotado',
      campos: `<dl class="datos">${p.nit ? `<dt>NIT</dt><dd><span class="serial-chip">${esH(p.nit)}</span></dd>` : ''}${p.contacto ? `<dt>Contacto</dt><dd>${esH(p.contacto)}</dd>` : ''}${p.telefono ? `<dt>Teléfono</dt><dd>${esH(p.telefono)}</dd>` : ''}${p.correo ? `<dt>Correo</dt><dd>${esH(p.correo)}</dd>` : ''}${p.nota ? `<dt>Nota</dt><dd>${esH(p.nota)}</dd>` : ''}
          <dt>Compras hechas</dt><dd><b>${esH(String(st.n))}</b>${st.ultima ? `<span class="meta"> · la última el ${esH(App.fechaCorta(st.ultima))}</span>` : ''}</dd><dt>Este año</dt><dd><b>${esH(App.cop(st.anio))}</b></dd></dl>
        ${botones.length ? `<div class="tarea-pie">${botones.join('')}</div>` : ''}
        <div class="section-label">Último precio por artículo</div>
        ${precios.length ? `<table class="lineas-tabla"><thead><tr><th>Artículo</th><th>Cada uno</th><th>Cambio</th></tr></thead><tbody>${precios.map(x => `<tr><td><b>${esH(x.que)}</b><span class="meta">${esH(App.fechaCorta(x.fecha))}</span></td><td>${esH(App.cop(x.cada))}</td><td>${cambio(x)}</td></tr>`).join('')}</tbody></table>
        <p class="meta">Lo pagado se anota por toda la compra; en las de varios artículos se reparte según lo que valía cada uno al pedirlo.</p>` : '<p class="meta">Todavía no hay compras con precio.</p>'}
        <div class="section-label">Compras hechas${st.n ? ` (${st.n})` : ''}</div>
        ${st.n ? `<ol class="linea">${st.cs.slice(0, 8).map(c => `<li><b>${esH(c.que)} · ${esH(App.cop(c.valorReal))}</b><span class="meta">${esH([App.fechaCorta(c.fechaCompra), (EST_CO[c.estado] || [''])[0], 'pidió ' + c.pide].filter(Boolean).join(' · '))}</span></li>`).join('')}</ol>${st.n > 8 ? `<p class="meta">Se ven las 8 más nuevas. Todas están en Compras.</p>` : ''}` : '<p class="meta">Todavía no se le ha comprado nada.</p>'}`
    });
  }
  function formProv(p) {
    const nuevoP = !p;
    abrirAccion({
      titulo: nuevoP ? 'Agregar proveedor' : 'Editar proveedor', sub: nuevoP ? 'Con el nombre basta; lo demás se puede completar después.' : `Cambia los datos de ${p.nombre}. Las compras que ya se le hicieron siguen siendo suyas.`,
      campos: campoTxt('pvNombre', 'Nombre', p ? p.nombre : '', 'Ej: Ferretería El Faro', 80) +
        `<div class="field"><label for="pvNit">NIT con su dígito (opcional)</label><input id="pvNit" type="text" inputmode="tel" maxlength="20" autocomplete="off" value="${esH(p ? p.nit || '' : '')}" placeholder="Ej: 900000001-2"><span class="meta">Sin puntos, con un guion y el dígito de verificación. La app revisa que el dígito esté bien.</span></div>` +
        campoTxt('pvContacto', 'Persona de contacto (opcional)', p ? p.contacto : '', 'Nombre', 60) +
        `<div class="fields cols">${campoTxt('pvTel', 'Teléfono (opcional)', p ? p.telefono : '', 'Ej: 300 000 0000', 25)}${campoTxt('pvCorreo', 'Correo (opcional)', p ? p.correo : '', 'Ej: ventas@ejemplo.com', 80)}</div>` +
        campoTxt('pvNota', 'Nota (opcional)', p ? p.nota : '', 'Ej: entrega en 2 días, fía a 30', 200),
      primario: nuevoP ? 'Agregar' : 'Guardar cambios', icono: 'check', listo: nuevoP ? 'Listo: proveedor agregado.' : 'Listo: proveedor actualizado.',
      ops: () => {
        const nom = valor('pvNombre'), tel = valor('pvTel'), correo = valor('pvCorreo');
        if (nom.length < 2) return fallar('Escribe el nombre del proveedor.', 'pvNombre');
        const igual = provs().find(x => (!p || x.id !== p.id) && normNom(x.nombre) === normNom(nom));
        if (igual) return fallar(`Ya hay un proveedor llamado «${igual.nombre}».`, 'pvNombre');
        const n = leerNit(valor('pvNit'));
        if (n.error) return fallar(n.error, 'pvNit');
        const dueno = n.nit && provs().find(x => (!p || x.id !== p.id) && x.nit && nitSolo(x.nit) === nitSolo(n.nit));
        if (dueno) return fallar(`Ese NIT ya lo tiene «${dueno.nombre}».`, 'pvNit');
        if (!/^[0-9 +()-]*$/.test(tel)) return fallar('El teléfono lleva solo números, espacios, + o guiones.', 'pvTel');
        if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return fallar('Ese correo no está bien escrito.', 'pvCorreo');
        const datos = { nombre: nom, nit: n.nit, contacto: valor('pvContacto'), telefono: tel, correo, nota: valor('pvNota') };
        if (p) return [['mezclar', 'proveedores', p.id, datos]];
        return [['set', 'proveedores', window.nube.idNuevo('pv'), Object.assign(datos, { por: persona().nombre, porRol: persona().rol, en: A().hoyISO() })]];
      }
    });
    // En el iPhone el teclado de números no trae el guion: si lo escrito son solo números y el último es el dígito de verificación correcto, el guion se pone solo.
    $('acCampos').onchange = e => {
      if (!e.target || e.target.id !== 'pvNit') return;
      const t = e.target.value.replace(/[.\s]/g, '');
      if (/^\d{6,16}$/.test(t) && Number(t.slice(-1)) === dvNit(t.slice(0, -1))) e.target.value = `${t.slice(0, -1)}-${t.slice(-1)}`;
    };
  }

  /* ---------- acciones: bodega ---------- */
  /** Entregar un pedido. La bodega que entrega se escoge («Sale de la bodega»): propone la que se pidió si alcanza; si no, la primera que alcanza y, si ninguna, la que más tiene.
      Si sale de una bodega distinta a la pedida, hay que escribir por qué (lo ve quien pidió y queda en el pedido y en el movimiento). `desdeId`: el artículo de la bodega que ya viene escogida. */

  const lineasSolicitud = s => {
    if (Array.isArray(s.lineas) && s.lineas.length) {
      const ents = Array.isArray(s.entregas) ? s.entregas : null;
      return s.lineas.map((l, i) => {
        const base = l && typeof l === 'object' ? l : {};
        if (!ents) return base;
        const e = ents[i] && typeof ents[i] === 'object' ? ents[i] : {};
        return {
          ...base,
          entregado: Math.max(0, num(e.entregado)),
          estado: e.estado || 'pendiente',
          motivo: e.motivo || '',
          bodegaSurte: e.bodegaSurte || ''
        };
      });
    }
    const parcial = /^Se entregaron (\d+) de (\d+)/.exec(s.motivo || '');
    return [{
      articuloId: s.articuloId || '', articulo: s.articulo, unidad: s.unidad || artPorId(s.articuloId)?.unidad || '',
      cantidad: cantLinea(s), entregado: s.estado === 'entregada' ? num(parcial?.[1] || cantLinea(s)) : 0,
      estado: s.estado === 'entregada' ? parcial ? 'parcial' : 'entregada' : s.estado === 'rechazada' ? 'no' : 'pendiente',
      motivo: s.motivo || '', bodegaSurte: s.bodegaSurte || ''
    }];
  };
  const faltaSol = l => Math.max(0, cantLinea(l) - Math.max(0, num(l.entregado)));
  const pedidoAbierto = s => ['pendiente', 'parcial'].includes(s.estado);
  const cantidadSolicitud = s => {
    const ls = lineasSolicitud(s);
    return ls.length > 1 ? resumenLineas(ls) : cantTxt(cantLinea(ls[0]), ls[0].unidad);
  };
  const puedeEntregar = () => esBodega() || esJefe();
  const compraDeFaltantes = s => D().compras.find(c => c.id === 'co-falta-' + s.id);
  const accionFaltantes = s => puedeEntregar() && !compraDeFaltantes(s) && lineasSolicitud(s).some(l => faltaSol(l) && (l.estado === 'no' || l.estado === 'parcial'))
    ? boton('comprarfalta', 'Pedir compra de lo que falta', 'carrito', ' data-id="' + esH(s.id) + '"', 'small ghost') : '';
  function comprarFaltantes(s) {
    if (!puedeEntregar() || compraDeFaltantes(s)) return null;
    const ls = lineasSolicitud(s).filter(l => faltaSol(l) && (l.estado === 'no' || l.estado === 'parcial'));
    const faltantes = ls.map(l => ({ a: artPorId(l.articuloId), cantidad: faltaSol(l) }));
    if (!faltantes.length || faltantes.some(l => !l.a)) return fallar('Revisa los artículos faltantes en el catálogo de Bodega.');
    return pedirCompra('', 0, null, s.id, faltantes);
  }

  function tablaSolicitud(s) {
    const estados = { pendiente: 'Pendiente', entregada: 'Entregada', parcial: 'Parcial', no: 'No hay' };
    return `<table class="tabla"><thead><tr><th>Artículo</th><th>Pedido</th><th>Entregado</th><th>Estado</th></tr></thead><tbody>${lineasSolicitud(s).map(l =>
      `<tr><td>${esH(l.articulo)}${l.nota ? '<br>' + esH(l.nota) : ''}</td><td>${esH(cantTxt(cantLinea(l), l.unidad))}</td><td>${esH(cantTxt(Math.max(0, num(l.entregado)), l.unidad))}${l.bodegaSurte ? '<br>' + esH(l.bodegaSurte) : ''}</td>
      <td>${esH(estados[l.estado] || estados.pendiente)}${l.motivo ? '<br>' + esH(l.motivo) : ''}</td></tr>`).join('')}</tbody></table>`;
  }

  function entregarLineas(s) {
    if (!puedeEntregar() || !pedidoAbierto(s)) return;
    const lineas = lineasSolicitud(s), ped = bodegaSol(s);
    const disponibles = lineas.map(l => {
      const d = dondeSol({ ...s, articuloId: l.articuloId });
      return d?.todos || [];
    });
    const cantidades = new Map();
    const iniciales = disponibles.map((todos, i) => {
      const falta = faltaSol(lineas[i]), hay = a => cantidades.get(a.id) ?? num(a.cantidad);
      const a = todos.find(a => bodegaDe(a) === ped && hay(a) > 0) || todos.find(a => hay(a) > 0) || todos[0];
      if (!a) return { id: '', n: 0, motivo: '' };
      const n = Math.min(falta, hay(a));
      cantidades.set(a.id, hay(a) - n);
      return { id: a.id, n, motivo: bodegaDe(a) !== ped && n ? 'En ' + ped + ' no alcanzaba' : '' };
    });
    abrirAccion({
      titulo: 'Entregar material', sub: `${s.pide} · ${cantidadSolicitud(s)} · ${ped}`,
      proyectoFijo: true,
      campos: (s.proyecto ? campoSel('acProy', 'Proyecto del pedido', [[s.proyectoId || '', nombreProyecto(s)]], s.proyectoId || '') : '') + lineas.map((l, i) => {
        const falta = faltaSol(l), inicial = iniciales[i];
        return `<section class="f3-entrega"><div class="f3-ent-cab"><b>${esH(l.articulo)}</b><span class="meta">${esH('Pedido ' + cantLinea(l) + ' · Entregado ' + Math.max(0, num(l.entregado)))}</span></div>
          ${l.nota ? '<p class="meta f3-ent-nota">' + esH(l.nota) + '</p>' : ''}
          ${falta ? `<div class="f3-ent-grid">${campoNum('enCant' + i, 'Cantidad', inicial.n, 0, falta)}${campoSel('enBod' + i, 'Sale de la bodega', disponibles[i].length ? disponibles[i].map(a => [a.id, bodegaDe(a) + ' · ' + textoHay(a)]) : [['', 'Sin artículo en bodega']], inicial.id)}</div>` +
            `<div id="enOtra${i}" ${inicial.motivo ? '' : 'hidden'}>${campoTxt('enMotBod' + i, 'Por qué sale de otra bodega', inicial.motivo, '', 160)}</div>
            <label class="switch-fila f3-ent-no"><span class="switch-caja"><input type="checkbox" id="enNo${i}" ${l.estado === 'no' || l.motivo ? 'checked' : ''}><span class="switch-riel" aria-hidden="true"></span></span><span>No hay lo que falta</span></label>
            <div id="enMotWrap${i}" ${l.estado === 'no' || l.motivo ? '' : 'hidden'}>${campoTxt('enMot' + i, 'Motivo', l.motivo, 'Ej: se agotó', 160)}</div>`
            : '<p class="meta">Entrega completa</p>'}</section>`;
      }).join(''),
      primario: 'Guardar entrega', icono: 'entrega', listo: 'Entrega guardada.',
      ops: () => {
        const cambios = [], saldos = new Map();
        for (let i = 0; i < lineas.length; i++) {
          const l = lineas[i], falta = faltaSol(l);
          if (!falta) continue;
          const n = entero('enCant' + i), a = artPorId(valor('enBod' + i)), no = $('enNo' + i).checked && n < falta;
          const motivo = no ? valor('enMot' + i) : '', distinta = a && bodegaDe(a) !== ped, motivoBodega = distinta ? valor('enMotBod' + i) : '';
          if (!(n >= 0 && n <= falta)) return fallar('Escribe una cantidad entre cero y lo que falta.', 'enCant' + i);
          if (no && !motivo) return fallar('Escribe por qué no hay lo que falta.', 'enMot' + i);
          if (n > 0 && !a) return fallar('Elige de qué bodega sale.', 'enBod' + i);
          if (n > 0 && distinta && motivoBodega.length < 5) return fallar('Explica por qué sale de otra bodega.', 'enMotBod' + i);
          const hay = a ? saldos.get(a.id) ?? num(a.cantidad) : 0;
          if (n > hay) return fallar('La cantidad supera lo disponible en esa bodega.', 'enCant' + i);
          if (!n && motivo === (l.motivo || '')) continue;
          const entregado = num(l.entregado) + n, estado = n === falta ? 'entregada' : entregado > 0 ? 'parcial' : no ? 'no' : 'pendiente';
          const siguiente = { ...l, entregado, estado, motivo };
          let stock = null;
          if (n) {
            saldos.set(a.id, hay - n);
            siguiente.bodegaSurte = bodegaDe(a);
            const datos = { articuloId: a.id, articulo: a.nombre, tipo: 'salida', motivo: 'entrega', cantidad: n, saldo: hay - n, persona: s.pide,
              proyectoId: s.proyectoId || '', proyecto: s.proyecto || '', solicitudId: s.id, lineaSolicitud: i, nota: motivo };
            if (distinta) Object.assign(datos, { bodegaPedida: ped, motivoBodega });
            stock = { a: { ...a, cantidad: hay }, n, datos, id: 'mo-sol-' + s.id + '-' + i + '-' + entregado };
          }
          cambios.push({ i, siguiente, stock });
        }
        if (!cambios.length) return fallar('Indica cuánto entregaste o marca lo que no hay.');
        accion.ejecutar = () => guardarEntrega(s, lineas, cambios);
        return [avisarProyecto(s, 'Entrega de material actualizada', s.articulo), aviso(s.pideRol, 'Entrega de material actualizada', s.articulo)];
      }
    });
    disponibles.forEach((todos, i) => {
      if (!$('enBod' + i)) return;
      $('enNo' + i).onchange = () => { $('enMotWrap' + i).hidden = !$('enNo' + i).checked; };
      $('enBod' + i).onchange = () => {
        const a = todos.find(a => a.id === valor('enBod' + i));
        const otra = a && bodegaDe(a) !== ped;
        $('enOtra' + i).hidden = !otra;
        $('enMotBod' + i).value = otra ? 'En ' + ped + ' no alcanzaba' : '';
        $('enCant' + i).value = a ? Math.min(faltaSol(lineas[i]), num(a.cantidad)) : 0;
      };
    });
  }

  async function guardarEntrega(s, lineas, cambios) {
    const progreso = lineas.slice(), control = { col: 'solicitudes', id: s.id, estado: s.estado, avance: s.avance || 0 };
    const huboEntrega = cambios.some(c => !!c.stock);
    let lote = [], ids = new Set(), hechos = 0;
    const guardarLote = async esFinal => {
      if (!lote.length) return;
      vistos = {};
      const ops = [];
      for (const { i, siguiente, stock } of lote) {
        progreso[i] = siguiente;
        if (stock) ops.push(...mover(stock.a, -stock.n, stock.datos, stock.id));
      }
      const todas = progreso.every(l => !faltaSol(l)), algunas = progreso.some(l => l.entregado > 0);
      const estado = todas ? 'entregada' : algunas ? 'parcial' : 'pendiente';
      const avance = control.avance + 1;
      const opCorreo = esFinal ? correoCola({
        tipo: huboEntrega ? 'pedido-entregado' : 'pedido-no-entregado',
        paraCorreo: correoDeQuienPidio(s),
        asunto: (huboEntrega ? (estado === 'entregada' ? 'Pedido entregado' : 'Entrega parcial de tu pedido') : 'Pedido sin stock') + ' · ' + s.articulo,
        resumen: huboEntrega
          ? `${persona().nombre} actualizó la entrega de tu pedido (${s.articulo}): ${estado === 'entregada' ? 'entregado completo' : 'entregado en parte'}.`
          : `${persona().nombre} indicó que no hay existencias para tu pedido (${s.articulo}).`,
        filas: filasPedidoCorreo(s, progreso),
        total: 0,
        proyecto: s.proyecto ?? '',
        enlace: '#/inventario/pedidos/' + s.id
      }) : null;
      const patchSol = Array.isArray(s.entregas)
        ? {
            entregas: progreso.map(l => ({
              entregado: Math.max(0, num(l.entregado)),
              estado: l.estado || 'pendiente',
              motivo: l.motivo || '',
              bodegaSurte: l.bodegaSurte || ''
            })),
            estado, avance, entregadaPor: persona().nombre, fechaEntrega: ahora()
          }
        : { lineas: progreso.slice(), estado, avance, entregadaPor: persona().nombre, fechaEntrega: ahora() };
      await guardarEscrituras(ops.concat([['mezclar', 'solicitudes', s.id, patchSol], opCorreo].filter(Boolean)), 5, control);
      hechos++;
      control.avance = avance;
      control.estado = estado;
      lote = [];
      ids = new Set();
    };
    try {
      for (const c of cambios) {
        if (lote.length >= (esJefe() ? 2 : LOTE_INVENTARIO_F3) || (c.stock && ids.has(c.stock.a.id))) await guardarLote(false);
        lote.push(c);
        if (c.stock) ids.add(c.stock.a.id);
      }
      await guardarLote(true);
    } catch (e) { e.hechos = hechos; throw e; }
  }


  function entregar(s, desdeId) {
    if (Array.isArray(s.lineas)) return entregarLineas(s);
    const d = dondeSol(s);
    if (!d) { A().toast('Ese artículo ya no existe en bodega.'); return; }
    const { a, todos, ped } = d, pedido = cantLinea(s);
    if (!todos.some(x => num(x.cantidad) > 0)) { A().toast(`No hay ${a.nombre} en ninguna bodega. Pide la compra o cierra el pedido con «No entregar».`); return; }
    const dado = desdeId ? todos.find(x => x.id === desdeId) : null;
    const inicial = dado || (d.propio && num(d.propio.cantidad) >= pedido ? d.propio : null) || todos.find(x => num(x.cantidad) >= pedido) || todos.reduce((m, x) => (num(x.cantidad) > num(m.cantidad) ? x : m), todos[0]);
    // El texto que ya viene escrito cuando sale de otra bodega: no había o no alcanzaba en la que se pidió.
    const motivoPre = x => (bodegaDe(x) === ped || d.hayPed >= pedido ? '' : `En ${ped} ${d.hayPed > 0 ? 'no alcanzaba' : 'no había'}`);
    const maxDe = x => num(x.cantidad), ayudaMax = x => `Máximo ${maxDe(x)}: lo que hay en la bodega de ${bodegaDe(x)}.`;
    const opsDesde = todos.map(x => [x.id, `${bodegaDe(x)} · ${num(x.cantidad) > 0 ? 'hay ' + cantTxt(x.cantidad, x.unidad) : 'agotado'}${bodegaDe(x) === ped ? ' (la que pidió)' : ''}`]);
    abrirAccion({
      titulo: 'Entregar material', sub: `${s.pide} pidió ${cantTxt(pedido, a.unidad)} de ${a.nombre} para la bodega de ${ped}.`,
      campos: campoSel('acDesde', 'Sale de la bodega', opsDesde, inicial.id) +
        `<div id="acMotivoBodBox"${bodegaDe(inicial) === ped ? ' hidden' : ''}>${campoTxt('acMotivoBod', '¿Por qué sale de otra bodega?', motivoPre(inicial), 'Ej: En ' + ped + ' no había', 160)}<span class="meta">Lo verá quien pidió y queda en el registro.</span></div>` +
        campoNum('acCant', `Cantidad que entregas (${esH(a.unidad)})`, Math.min(pedido, maxDe(inicial)), 1, maxDe(inicial), ayudaMax(inicial)) +
        elegirProyecto('acProy', s),
      primario: 'Entregar', icono: 'entrega', listo: `Listo: entregado a ${s.pide}. Ya se restó de la bodega.`,
      ops: () => {
        const desde = artPorId(valor('acDesde')), n = entero('acCant');
        if (!desde || !todos.some(x => x.id === desde.id)) return fallar('Escoge de qué bodega sale.', 'acDesde');
        // La cantidad se vuelve a leer aquí: otra persona pudo sacar mientras la hoja estaba abierta.
        const bod = bodegaDe(desde), otra = bod !== ped, hay = num(desde.cantidad), motivoBod = valor('acMotivoBod');
        if (!(n > 0)) return fallar('Escribe una cantidad entera mayor que 0.', 'acCant');
        if (n > hay) return fallar(`Solo hay ${cantTxt(hay, desde.unidad)} en la bodega de ${bod}.`, 'acCant');
        if (otra && motivoBod.length < 5) return fallar('Escribe por qué sale de otra bodega (lo verá quien pidió y queda en el registro).', 'acMotivoBod');
        const parcial = n < pedido ? `Se entregaron ${n} de ${pedido}` : '';
        accion.listo = otra ? `Listo: entregado a ${s.pide}. Salió de la bodega de ${bod} y ya se restó de ahí.` : `Listo: entregado a ${s.pide}. Ya se restó de la bodega.`;
        const datosSol = { estado: 'entregada', entregadaPor: persona().nombre, fechaEntrega: ahora(), motivo: parcial, bodegaSurte: bod, articuloSurteId: desde.id };
        if (otra) datosSol.motivoBodega = motivoBod;
        const datosMov = { articuloId: desde.id, articulo: desde.nombre, tipo: 'salida', motivo: 'entrega', cantidad: n, saldo: hay - n, persona: s.pide, ...datosProyecto('acProy', s), nota: parcial, solicitudId: s.id };
        if (otra) Object.assign(datosMov, { bodegaPedida: ped, motivoBodega: motivoBod });   // el movimiento queda en la bodega que entrega (mover() pone `bodega`)
        return [
          ['mezclar', 'solicitudes', s.id, datosSol],
          ...mover(desde, -n, datosMov),
          avisarProyecto(s, 'Pedido entregado', s.articulo + ' · ' + n),
          aviso(s.pideRol, 'Tu pedido está listo', otra
            ? `${persona().nombre} te entregó ${cantTxt(n, desde.unidad)} de ${desde.nombre}: salió de la bodega de ${bod} (pediste para ${ped}). ${sinPunto(motivoBod)}.`
            : `${persona().nombre} te entregó ${cantTxt(n, desde.unidad)} de ${desde.nombre} (bodega ${bod}).`, false, s.pideRol === 'asistente' ? bodegaSol(s) : ''),
          correoCola({
            tipo: 'pedido-entregado',
            paraCorreo: correoDeQuienPidio(s),
            asunto: 'Pedido entregado · ' + s.articulo,
            resumen: otra
              ? `${persona().nombre} te entregó ${cantTxt(n, desde.unidad)} de ${desde.nombre}: salió de la bodega de ${bod} (pediste para ${ped}). ${sinPunto(motivoBod)}.`
              : `${persona().nombre} te entregó ${cantTxt(n, desde.unidad)} de ${desde.nombre} (bodega ${bod}).${parcial ? ' ' + parcial + '.' : ''}`,
            filas: [{ articulo: recorta(desde.nombre || s.articulo || '', 120), cantidad: cantTxt(n, desde.unidad), valor: 0 }],
            total: 0,
            proyecto: s.proyecto ?? '',
            enlace: '#/inventario/pedidos/' + s.id
          })
        ];
      }
    });
    // Al escoger otra bodega cambian el máximo y el texto del porqué (si todavía es el que venía escrito).
    let pre = motivoPre(inicial);
    $('acDesde').addEventListener('change', () => {
      const x = artPorId(valor('acDesde')); if (!x) return;
      const otra = bodegaDe(x) !== ped, c = $('acCant');
      $('acMotivoBodBox').hidden = !otra;
      if (otra && (!valor('acMotivoBod') || valor('acMotivoBod') === pre)) $('acMotivoBod').value = motivoPre(x);
      pre = motivoPre(x);
      c.max = maxDe(x); c.value = Math.min(pedido, maxDe(x)) || 1;
      if ($('acCantAy')) $('acCantAy').textContent = ayudaMax(x);
    });
  }
  function noEntregar(s) {
    abrirAccion({
      titulo: 'No entregar', sub: `${s.pide} pidió ${s.articulo}: ${num(s.cantidad)}.`,
      campos: campoTxt('acMotivo', 'Motivo (lo verá quien pidió)', '', 'Ej: no hay; ya se pidió la compra', 160),
      primario: 'No entregar', listo: 'Listo: pedido cerrado sin entregar.',
      ops: () => {
        if (!valor('acMotivo')) return fallar('Escribe el motivo.', 'acMotivo');
        return [['mezclar', 'solicitudes', s.id, { estado: 'rechazada', entregadaPor: persona().nombre, fechaEntrega: ahora(), motivo: valor('acMotivo') }],
          avisarProyecto(s, 'Pedido no entregado', s.articulo + ' · ' + valor('acMotivo')),
          aviso(s.pideRol, 'Tu pedido no se entregó', `${s.articulo}: ${valor('acMotivo')}.`, false, s.pideRol === 'asistente' ? bodegaSol(s) : ''),
          correoCola({
            tipo: 'pedido-no-entregado',
            paraCorreo: correoDeQuienPidio(s),
            asunto: 'Pedido no entregado · ' + s.articulo,
            resumen: `${persona().nombre} cerró tu pedido de ${s.articulo} sin entregar: ${valor('acMotivo')}.`,
            filas: filasPedidoCorreo(s),
            total: 0,
            proyecto: s.proyecto ?? '',
            enlace: '#/inventario/pedidos/' + s.id
          })];
      }
    });
  }
  /* «Pedir material»: primero se escoge para qué bodega y luego el artículo. La última bodega se recuerda en el teléfono (solo una comodidad: si no se puede guardar, se pregunta de nuevo). */
  const LS_BODEGA = 'inv.miBodega';
  const leerMiBodega = propio => {
    try {
      if (propio) {
        const q = localStorage.getItem(LS_BODEGA + '.quien'), me = (persona() && persona().correo) || '';
        if (!q || !me || q !== me) return '';
      }
      const b = localStorage.getItem(LS_BODEGA);
      return BODEGAS.includes(b) ? b : '';
    } catch (e) { return ''; }
  };
  const guardarMiBodega = b => {
    try {
      localStorage.setItem(LS_BODEGA, b);
      const me = (persona() && persona().correo) || '';
      if (me) localStorage.setItem(LS_BODEGA + '.quien', me);
    } catch (e) { /* sin guardar: no pasa nada */ }
  };
  /** Los artículos para un pedido «para la bodega X»: los de X y, aparte, los que X no tiene y alguna otra bodega sí (uno por artículo: el de la bodega que más tiene). */
  const opcionesPedido = bod => {
    const porNombre = (x, y) => String(x.nombre).localeCompare(String(y.nombre));
    const propios = articulos().filter(a => bodegaDe(a) === bod).sort(porNombre), otros = [];
    articulos().filter(a => bodegaDe(a) !== bod && !propios.some(p => mismoArt(p, a))).forEach(a => {
      const i = otros.findIndex(o => mismoArt(o, a));
      if (i < 0) otros.push(a); else if (num(a.cantidad) > num(otros[i].cantidad)) otros[i] = a;
    });
    return { propios, otros: otros.sort(porNombre) };
  };
  const htmlOpcionesPedido = (bod, v) => {
    const { propios, otros } = opcionesPedido(bod);
    const op = (a, conBodega) => `<option value="${esH(a.id)}"${a.id === v ? ' selected' : ''}>${esH(`${a.nombre}${conBodega ? ' · ' + bodegaDe(a) : ''} (${textoHay(a)})`)}</option>`;
    return (propios.length ? `<optgroup label="${esH('Bodega de ' + bod)}">${propios.map(a => op(a, false)).join('')}</optgroup>` : '')
      + (otros.length ? `<optgroup label="Solo en otras bodegas">${otros.map(a => op(a, true)).join('')}</optgroup>` : '');
  };

  function pedirMaterial(artId) {
    if (!articulos().length) { A().toast('Todavía no hay artículos en bodega.'); return; }
    const a0 = artId ? artPorId(artId) : null, bod0 = a0 ? bodegaDe(a0) : leerMiBodega() || (esBodega() ? window.DEMO.sedeDe(persona()) : BODEGAS[0]);
    const kits = (D().kits || []).filter(k => k.activo);
    const inicial = a0 ? [{ articuloId: a0.id, cantidad: 1 }] : [];
    let editor, borrador;
    abrirAccion({
      titulo: 'Pedir material de bodega', sub: `Le llega el aviso a ${nombreRol('asistente')}.`,
      campos: elegirProyecto('acProy') + avisoBorrador +
        campoSel('acBod', '¿Para qué bodega?', BODEGAS.map(b => [b, b]), bod0) +
        campoTxt('acPara', 'Para qué', '', 'Ej: viaje de campo', 120) +
        (kits.length ? `<details class="f3-panel plegable"><summary>Usar un kit</summary><div class="f3-panel-cuerpo">${campoSel('f3Kit', 'Kit', kits.map(k => [k.id, k.nombre]), kits[0].id)}
        ${campoNum('f3Personas', '¿Para cuántas personas?', 1, 1, 9999)}${botonFila('Agregar kit', 'id="f3UsarKit"')}</div></details>` : '') +
        panelPegar() + barraLineas() + '<div id="f3Lineas"></div>' + botonAgregarFin() + botonEscanear('art'),
      primario: 'Pedir', icono: 'enviar', listo: 'Listo: pedido enviado a Bodega.',
      ops: () => {
        if (!borrador.listo()) return false;
        const bod = valor('acBod'), lineas = editor.leer();
        if (!BODEGAS.includes(bod)) return fallar('Escoge para qué bodega es el pedido.', 'acBod');
        if (!valor('acPara')) return fallar('Escribe para qué lo necesitas.', 'acPara');
        if (!lineas.length || lineas.some(l => !l.articulo || !Number.isInteger(l.cantidad) || l.cantidad < 1 || l.cantidad > 99999)) return fallar('Escoge un artículo y escribe una cantidad entera mayor que cero en cada línea.');
        if (new Set(lineas.map(l => l.articuloId)).size !== lineas.length) return fallar('Hay artículos repetidos. Suma sus cantidades en una sola línea.');
        guardarMiBodega(bod);
        const primera = lineas[0], articulo = lineas.length === 1 ? primera.articulo : `${primera.articulo} y ${lineas.length - 1} más`, id = borrador.id();
        accion.control = { col: 'solicitudes', id, crear: true };
        return [
          ['set', 'solicitudes', id, { clienteId: id, articuloId: lineas.length === 1 ? primera.articuloId : '', articulo,
            unidad: lineas.length === 1 ? primera.unidad : 'artículos', cantidad: lineas.length === 1 ? primera.cantidad : lineas.length,
            lineas: lineas.map(l => ({ ...l })),
            entregas: lineas.map(() => ({ entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' })), pide: persona().nombre,
            pideRol: persona().rol, paraQue: valor('acPara'), ...datosProyecto('acProy'), estado: 'pendiente', fecha: ahora(),
            entregadaPor: '', fechaEntrega: '', motivo: '', bodega: bod, pideUid: window.nube.uid(), pideCorreo: window.nube.correo() }],
          aviso('asistente', 'Nuevo pedido de material', `${persona().nombre} pide ${articulo} para la bodega de ${bod}.`, bod !== window.DEMO.sedeDe(persona()), bod)
        ];
      },
      alGuardar: () => borrador.borrar()
    });
    editor = editorMaterial({ tipo: 'material', bodega: () => valor('acBod'), inicial, alCambiar: () => borrador?.guardar() });
    const restaurar = d => { $('acBod').value = d.bodega; $('acBod').dispatchEvent(new Event('input')); $('acPara').value = d.para; editor.llenar(d.lineas); };
    borrador = conectarBorrador('so', () => ({ bodega: valor('acBod'), para: valor('acPara'), lineas: editor.leer() }),
      restaurar, () => restaurar({ bodega: bod0, para: '', lineas: inicial }), () => valor('acProy'));
    $('acBod').onchange = () => { editor.actualizarBodega(true); borrador.guardar(); };
    $('acPara').oninput = $('acProy').onchange = borrador.guardar;
    const agregar = ls => editor.agregar(ls);
    conectarPegar(() => valor('acBod'), agregar);
    if (kits.length) $('f3UsarKit').onclick = () => {
      const k = kits.find(x => x.id === valor('f3Kit')), n = entero('f3Personas');
      if (!k || !(n > 0 && n <= 9999)) return fallar('Escribe para cuántas personas es el kit.', 'f3Personas');
      const propios = opcionesPedido(valor('acBod')).propios;
      const ls = k.lineas.map(l => {
        const a = artPorId(l.articuloId);
        return { a: a && (propios.find(p => mismoArt(a, p)) || a), cantidad: l.cantidad * n };
      });
      if (ls.some(l => !l.a)) return fallar('Falta un artículo del kit en el catálogo. Pide a Bodega que revise el kit.', 'f3Kit');
      if (agregar(ls)) $('f3Kit').closest('details').open = false;
    };
  }

  const gestionaKits = () => esBodega() || ['jefe', 'admin'].includes(persona()?.rol);
  function htmlKits() {
    const kits = D().kits || [];
    return `<div class="row">${boton('kitnuevo', 'Crear kit', 'mas', '', 'primary')}</div>` + (kits.length ? kits.map(k =>
      `<article class="card"><div class="card-title">${esH(k.nombre)}</div><p class="meta">${esH(k.descripcion)} · ${esH(cuentaLineas(k.lineas))} por persona${k.activo ? '' : ' · Inactivo'}</p>${boton('kiteditar', 'Editar kit', '', ` data-id="${esH(k.id)}"`, 'small ghost')}</article>`
    ).join('') : '<p class="meta">Todavía no hay kits.</p>');
  }
  function editarKit(k) {
    let editor;
    abrirAccion({
      titulo: k ? 'Editar kit' : 'Crear kit',
      campos: campoTxt('kitNombre', 'Nombre', k?.nombre, 'Ej: Kit de campo', 100) +
        campoTxt('kitDescripcion', 'Descripción', k?.descripcion, 'Qué incluye el kit', 200) +
        `<label class="switch-fila"><span class="switch-caja"><input type="checkbox" id="kitActivo" ${k?.activo === false ? '' : 'checked'}><span class="switch-riel" aria-hidden="true"></span></span><span>Kit activo</span></label>
        <p class="meta">Escribe la cantidad de cada artículo por persona.</p>${barraLineas()}<div id="f3Lineas"></div>${botonAgregarFin()}`,
      primario: 'Guardar kit', listo: 'Kit guardado.',
      ops: () => {
        const nombre = valor('kitNombre'), lineas = editor.leer();
        if (!nombre) return fallar('Escribe el nombre del kit.', 'kitNombre');
        if (!lineas.length || lineas.some(l => !l.articulo || !Number.isInteger(l.cantidad) || l.cantidad < 1 || l.cantidad > 99999)
          || new Set(lineas.map(l => l.articuloId)).size !== lineas.length) return fallar('Escoge artículos distintos y escribe cantidades enteras mayores que cero.');
        const datos = { nombre, descripcion: valor('kitDescripcion'), activo: $('kitActivo').checked, lineas: lineas.map(({ articuloId, cantidad }) => ({ articuloId, cantidad })) };
        return k ? [['mezclar', 'kits', k.id, datos]] : [['set', 'kits', window.nube.idNuevo('kit'), { ...datos, por: window.nube.correo(), en: ahora() }]];
      }
    });
    editor = editorMaterial({ tipo: 'kit', bodega: bodegaNuevaDefecto, inicial: k?.lineas || [], alCambiar: () => {} });
  }


  /** Primer paso de «Registrar entrada»: ¿qué está entrando? Una devolución o una compra que llegó. */
  function entradaPaso1(artId) {
    const idA = artId ? ` data-id="${esH(artId)}"` : '';
    abrirAccion({
      titulo: 'Registrar entrada', sub: '¿Qué está entrando a la bodega?',
      campos: `<div class="list">${boton('entdev', 'Es una devolución', 'importar', idA, 'primary')}${boton('entcompra', 'Llegó una compra', 'caja', '', 'primary')}</div>
        <p class="meta">Una compra se recibe aparte porque queda atada a su pedido: se suma lo que llegó y se avisa si llegó menos.</p>`
    });
  }
  /** Segundo paso: las compras ya hechas que faltan por recibir; cada una se recibe con su propio formulario. */
  function entradaCompras() {
    const lista = D().compras.filter(c => c.estado === 'comprado' && puedoRecibir(c));
    abrirAccion({
      titulo: 'Llegó una compra', sub: lista.length ? 'Escoge la compra que llegó. Ahí escribes cuánto llegó de cada cosa.' : 'Ahora no hay compras para que tú recibas. Lo que compraste tú lo recibe otra persona de Bodega. Cuando alguien registre una compra, aparece aquí.',
      campos: lista.length ? `<div class="list">${lista.map(c => `<div class="card"><b>${esH(c.que)}</b><span class="meta">${esH(['comprada en ' + (c.proveedor || 'el proveedor'), 'pidió ' + c.pide].join(' · '))}</span>${bodegasCompra(c).length ? `<span class="docs">${bodegasCompra(c).map(pillBod).join('')}</span>` : ''}${boton('recibir', textoRecibir(c), 'caja', ` data-id="${esH(c.id)}"`, 'primary small')}</div>`).join('')}</div>` : ''
    });
  }
  function entradaSalida(tipo, artId, directo) {
    const entrada = tipo === 'entrada';
    if (entrada && !directo) { entradaPaso1(artId); return; }
    // Primero la bodega y luego los artículos de esa bodega (cada una tiene su propia cantidad).
    const a0 = artId ? artPorId(artId) : null, bod0 = a0 ? bodegaDe(a0) : (BODEGAS.includes(sub.bodega) ? sub.bodega : BODEGAS[0]);
    abrirAccion({
      titulo: entrada ? 'Registrar entrada' : 'Registrar salida',
      sub: entrada ? 'Para lo que vuelve a la bodega (devoluciones).' : 'Para lo que sale sin pedido en la app: entrega directa, o algo dañado o perdido.',
      campos: campoSel('acBod', 'Bodega', BODEGAS.map(b => [b, b]), bod0) + campoSel('acArt', 'Artículo', opsArtBod(bod0), a0 ? a0.id : (opsArtBod(bod0)[0] || [''])[0]) + botonEscanear('art') + campoNum('acCant', 'Cantidad', 1, 1, 99999) +
        (entrada ? campoTxt('acPersona', 'Quién lo devolvió', '', 'Nombre', 60)
          : campoSel('acMotivoMov', 'Motivo', [['entrega', 'Entrega a una persona'], ['dano', 'Daño o pérdida']], 'entrega') + campoTxt('acPersona', 'A quién se entregó', '', 'Nombre (si es entrega)', 60)) +
        elegirProyecto('acProy') + campoTxt('acNota', entrada ? 'Nota (opcional)' : 'Nota (obligatoria si es daño o pérdida)', '', 'Ej: llegó con la caja rota', 160),
      primario: entrada ? 'Registrar entrada' : 'Registrar salida', icono: entrada ? 'importar' : 'entrega',
      listo: entrada ? 'Listo: entrada registrada. Ya se sumó a la bodega.' : 'Listo: salida registrada. Ya se restó de la bodega.',
      ops: () => {
        const a = artPorId(valor('acArt')), n = entero('acCant');
        if (!a) return fallar('Escoge un artículo.', 'acArt');
        if (bodegaDe(a) !== valor('acBod')) return fallar('Escoge un artículo de esa bodega.', 'acArt');
        if (!(n > 0)) return fallar('Escribe una cantidad entera mayor que 0.', 'acCant');
        const hay = num(a.cantidad), motivo = entrada ? 'devolucion' : valor('acMotivoMov');
        if (!entrada && n > hay) return fallar(`Solo hay ${cantTxt(hay, a.unidad)} en bodega.`, 'acCant');
        if (entrada && !valor('acPersona')) return fallar('Escribe quién lo devolvió.', 'acPersona');
        if (motivo === 'entrega' && !valor('acPersona')) return fallar('Escribe a quién se entregó.', 'acPersona');
        if (motivo === 'dano' && !valor('acNota')) return fallar('Escribe qué pasó en la nota.', 'acNota');
        return [
          ...mover(a, entrada ? n : -n, { articuloId: a.id, articulo: a.nombre, tipo: entrada ? 'entrada' : 'salida', motivo, cantidad: n, saldo: entrada ? hay + n : hay - n, persona: valor('acPersona'), ...datosProyecto('acProy'), nota: valor('acNota') }),
          motivo === 'dano' ? aviso('jefe', 'Material dañado o perdido', `${persona().nombre} registró ${cantTxt(n, a.unidad)} de ${a.nombre} (bodega ${bodegaDe(a)}) como daño o pérdida: ${valor('acNota')}.`, false, bodegaDe(a)) : null
        ];
      }
    });
    // Al cambiar de bodega, la lista de artículos pasa a ser la de esa bodega.
    $('acBod').addEventListener('change', () => { $('acArt').innerHTML = optionsHtml(opsArtBod(valor('acBod')), ''); });
  }
  /** Crea el mismo artículo en otra bodega: trae todos sus datos (nombre, código, categoría, unidad, mínimo, máximo, ubicación, precio y proveedor) con cantidad 0. */
  function copiarArticulo(a) {
    const faltan = BODEGAS.filter(b => b !== bodegaDe(a) && !gemelos(a).some(x => bodegaDe(x) === b));
    if (!faltan.length) { A().toast(`«${a.nombre}» ya está en las 3 bodegas.`); return true; }
    editarArticulo(null, '', a, faltan[0], faltan);
    return true;
  }
  /** `copia`: un artículo del que se copian los datos (para crearlo en otra bodega); `bodIni`/`bodsPosibles`: las bodegas que se pueden escoger en ese caso. */
  function editarArticulo(a, codigoInicial, copia, bodIni, bodsPosibles) {
    const nuevo = !a, base = a || copia || null;
    const hoyUni = a ? a.unidad : null;
    abrirAccion({
      titulo: nuevo ? (copia ? `Crear «${copia.nombre}» en otra bodega` : 'Agregar artículo') : 'Editar artículo',
      sub: nuevo ? (copia ? `Es el mismo artículo con todos sus datos, en otra bodega y con cantidad 0 (la cantidad entra con una entrada, un traslado o un conteo). Revísalos antes de guardar.` : 'Un artículo nuevo para una de las 3 bodegas.') : `Cambia los datos de ${a.nombre} (bodega ${bodegaDe(a)}). La cantidad se cambia con entradas, salidas o conteo, y de bodega con un traslado.`,
      campos: (nuevo ? campoSel('acBod', 'Bodega', (bodsPosibles || BODEGAS).map(b => [b, b]), bodIni || (BODEGAS.includes(sub.bodega) ? sub.bodega : BODEGAS[0])) : '') +
        campoTxt('acNom', 'Nombre', base ? base.nombre : '', 'Ej: guantes de nitrilo talla M', 80) +
        `<div class="field"><label for="acCodigo">Código de barras o el que tú uses (opcional)</label><div class="con-scan"><input id="acCodigo" type="text" maxlength="30" autocomplete="off" value="${esH(base ? base.codigo || '' : codigoInicial || '')}" placeholder="Ej: BOT042 o el de la etiqueta"><button type="button" class="btn-scan" data-accion="escancodigo" data-id="" aria-label="Escanear el código con la cámara" title="Escanear el código"><span data-ico="codigo"></span></button></div><span class="meta">De 3 a 30 letras o números, sin espacios ni guiones. Dentro de una bodega no se repite.</span></div>` +
        `<div class="fields cols">${campoSel('acCat', 'Categoría', CATEGORIAS.map(x => [x, x]), base && CATEGORIAS.includes(base.categoria) ? base.categoria : 'EPP')}<div class="field-unidad">${campoSel('acUni', 'Unidad', UNIDADES.map(u => [u, u]), base ? base.unidad : 'unidades')}</div></div><span class="meta err-txt" id="acUniAy" hidden></span>` +
        (nuevo ? campoNum('acCantIni', 'Cantidad que hay ahora', 0, 0, 99999) : '') +
        `<div class="fields cols">${campoNum('acMin', 'Mínimo (avisa al bajar de aquí)', base ? base.minimo : 2, 0, 99999)}${campoNum('acMax', 'Máximo (hasta dónde se compra)', base ? base.maximo : 10, 1, 99999)}</div>` +
        campoTxt('acUbi', 'Ubicación dentro de la bodega', base ? base.ubicacion : '', 'Ej: Estante B1', 80) +
        `<div class="fields cols">${campoNum('acCosto', 'Precio aprox. por unidad (pesos)', base ? base.costo : '', 0, null)}${campoProv('acProvH', 'Proveedor habitual', base ? base.proveedor : '', 'Ej: Ferretería El Faro', 80)}</div>`,
      primario: nuevo ? 'Agregar' : 'Guardar cambios', icono: 'check', listo: nuevo ? 'Listo: artículo agregado a la bodega.' : 'Listo: artículo actualizado.',
      ops: () => {
        // Se vuelve a leer el artículo: otra persona pudo cambiarlo (o moverle la cantidad) mientras esta hoja estaba abierta.
        const act = a ? artPorId(a.id) : null;
        if (a && !act) return fallar('Este artículo ya no existe: otra persona lo eliminó. Cierra la hoja y revisa la lista.');
        const mn = entero('acMin'), mx = entero('acMax'), costo = entero('acCosto'), ini = nuevo ? entero('acCantIni') : 0;
        if (!valor('acNom')) return fallar('Escribe el nombre.', 'acNom');
        const cod = valor('acCodigo').toUpperCase();
        if (cod && !/^[A-Z0-9]{3,30}$/.test(cod)) return fallar('El código lleva de 3 a 30 letras o números, sin espacios ni guiones.', 'acCodigo');
        const bod = nuevo ? valor('acBod') : bodegaDe(act);
        if (!BODEGAS.includes(bod)) return fallar('Escoge una de las 3 bodegas.', 'acBod');
        // Sin importar tildes, mayúsculas ni espacios de más: «Café» y «cafe » son el mismo nombre.
        if (articulos().some(x => normNom(x.nombre) === normNom(valor('acNom')) && bodegaDe(x) === bod && (!act || x.id !== act.id))) return fallar(`Ya hay un artículo con ese nombre en la bodega de ${bod} (no cuentan las tildes, las mayúsculas ni los espacios de más).`, 'acNom');
        const dueno = cod && articulos().find(x => x.codigo && normCod(x.codigo) === cod && bodegaDe(x) === bod && (!act || x.id !== act.id));
        if (dueno) return fallar(`Ese código ya lo tiene «${dueno.nombre}» en la bodega de ${bod}.`, 'acCodigo');
        if (!(mn >= 0)) return fallar('El mínimo debe ser un número entero, 0 o más.', 'acMin');
        if (!(mx > mn)) return fallar('El máximo debe ser mayor que el mínimo.', 'acMax');
        if (!(costo >= 0)) return fallar('Escribe el precio en pesos, sin puntos ni comas.', 'acCosto');
        if (nuevo && !(ini >= 0)) return fallar('La cantidad debe ser un número entero, 0 o más.', 'acCantIni');
        const datos = { nombre: valor('acNom'), codigo: cod, categoria: valor('acCat'), unidad: valor('acUni'), minimo: mn, maximo: mx, ubicacion: valor('acUbi'), costo, proveedor: valor('acProvH') };
        if (!nuevo) {
          // Solo se mandan los campos que cambiaron: así no se pisa lo que otra persona haya cambiado en los demás.
          // «Cambió» = distinto de lo que la persona vio al abrir la hoja (no de lo de ahora): así lo que otra persona cambió mientras tanto no se pisa.
          const cambio = {};
          Object.keys(datos).forEach(k => { const vio = ['minimo', 'maximo', 'costo'].includes(k) ? num(a[k]) : (a[k] || ''); if (datos[k] !== vio) cambio[k] = datos[k]; });
          if (!Object.keys(cambio).length) { accion.listo = 'No cambiaste nada.'; return []; }
          if (cambio.costo === undefined) return [['mezclar', 'articulos', act.id, cambio]];
          // El precio es el costo promedio del kárdex: cambiarlo a mano deja un ajuste de valor (cantidad 0) con el precio de antes y el de ahora.
          const movId = window.nube.idNuevo('mo');
          verArt(act);
          return [['mezclar', 'articulos', act.id, Object.assign({ ultimoMov: movId }, cambio)],
            movimiento({ bodega: bodegaDe(act), costoUnit: costo, articuloId: act.id, articulo: datos.nombre, tipo: 'ajuste', motivo: 'precio', cantidad: 0, saldo: num(act.cantidad), nota: `Cambió el precio de ${A().cop(num(act.costo))} a ${A().cop(costo)}` }, movId)];
        }
        datos.bodega = bod;
        const id = window.nube.idNuevo('ar');
        const movId = window.nube.idNuevo('mo');
        return [['set', 'articulos', id, Object.assign({ cantidad: ini }, ini > 0 ? { ultimoMov: movId } : {}, datos)],
          ini > 0 ? movimiento({ bodega: bod, costoUnit: datos.costo, articuloId: id, articulo: datos.nombre, tipo: 'entrada', motivo: 'inicial', cantidad: ini, saldo: ini, nota: copia ? `Creado desde la bodega de ${bodegaDe(copia)}` : 'Artículo nuevo' }, movId) : null];
      }
    });
    // Cambiar la unidad no convierte la cantidad: se avisa antes de guardar.
    if (!nuevo) $('acCampos').onchange = e => {
      if (!e.target || e.target.id !== 'acUni') return;
      const ay = $('acUniAy'), cambio = valor('acUni') !== hoyUni;
      ay.hidden = !cambio;
      ay.textContent = cambio ? `Ojo: hoy hay ${cantTxt(a.cantidad, hoyUni)}. Cambiar la unidad a «${valor('acUni')}» NO convierte la cantidad (quedarían ${num(a.cantidad)} ${valor('acUni')}). Si cambió la presentación, haz después un conteo.` : '';
    };
  }
  /** Traslado entre bodegas: sale de la bodega de origen y entra a la de destino (cada una con su movimiento), todo en una sola escritura.
      Si en la bodega de destino ya hay ese artículo (mismo nombre sin tildes ni mayúsculas, y misma unidad), se le suma; si no, se crea ahí con los mismos datos. */
  function trasladar(a0, destIni, cantIni) {
    const a = a0, origen = bodegaDe(a), destinos = BODEGAS.filter(b => b !== origen);
    abrirAccion({
      titulo: 'Trasladar a otra bodega', sub: `${a.nombre}: hoy hay ${cantTxt(a.cantidad, a.unidad)} en la bodega de ${origen}.`,
      campos: campoSel('acDest', 'Bodega de destino', destinos.map(b => [b, b]), destinos.includes(destIni) ? destIni : destinos[0]) + campoNum('acCant', 'Cantidad que se traslada', cantIni > 0 ? Math.min(cantIni, Math.max(1, num(a.cantidad))) : 1, 1, 99999) + campoTxt('acNota', 'Nota (opcional)', '', 'Ej: para el proyecto de Bogotá', 160),
      primario: 'Trasladar', icono: 'entrega', listo: 'Listo: traslado registrado. Ya salió de una bodega y entró a la otra.',
      ops: () => {
        // Se usan los datos de este momento (otra persona pudo mover cantidades o el precio mientras la hoja estaba abierta).
        const a = artPorId(a0.id) || a0, n = entero('acCant'), dest = valor('acDest'), hay = num(a.cantidad), nota = valor('acNota');
        if (!destinos.includes(dest)) return fallar('Escoge la bodega de destino.', 'acDest');
        if (!(n > 0)) return fallar('Escribe una cantidad entera mayor que 0.', 'acCant');
        if (n > hay) return fallar(`Solo hay ${cantTxt(hay, a.unidad)} en ${origen}.`, 'acCant');
        const tid = window.nube.idNuevo('tr'), d = articulos().find(x => x.id !== a.id && bodegaDe(x) === dest && normNom(x.nombre) === normNom(a.nombre));
        if (d && !mismoArt(d, a)) return fallar(`En la bodega de ${dest} ya hay «${d.nombre}» en otra unidad (${d.unidad}). Cámbiale la unidad o el nombre antes de trasladar.`, 'acDest');
        const sale = mover(a, -n, { articuloId: a.id, articulo: a.nombre, tipo: 'salida', motivo: 'traslado', cantidad: n, saldo: hay - n, nota: `Traslado a ${dest}${nota ? ': ' + nota : ''}`, trasladoId: tid, bodegaOtra: dest });
        const notaIn = `Traslado desde ${origen}${nota ? ': ' + nota : ''}`;
        if (d) return [...sale, ...mover(d, n, { costoUnit: num(a.costo), costoNuevo: promedio(num(d.cantidad), num(d.costo), n, num(a.costo)), articuloId: d.id, articulo: d.nombre, tipo: 'entrada', motivo: 'traslado', cantidad: n, saldo: num(d.cantidad) + n, nota: notaIn, trasladoId: tid, bodegaOtra: origen })];
        const id = window.nube.idNuevo('ar'), movId = window.nube.idNuevo('mo');
        const codigoAlla = a.codigo && !articulos().some(x => x.codigo === a.codigo && bodegaDe(x) === dest) ? a.codigo : '';
        return [...sale, ['set', 'articulos', id, { nombre: a.nombre, codigo: codigoAlla, categoria: a.categoria, unidad: a.unidad, cantidad: n, ultimoMov: movId, minimo: num(a.minimo), maximo: num(a.maximo), ubicacion: '', costo: num(a.costo), proveedor: a.proveedor || '', bodega: dest }],
          movimiento({ bodega: dest, bodegaOtra: origen, costoUnit: num(a.costo), articuloId: id, articulo: a.nombre, tipo: 'entrada', motivo: 'traslado', cantidad: n, saldo: n, nota: notaIn, trasladoId: tid }, movId)];
      }
    });
  }
  /** Cuánto sale de un artículo (últimos 30 días) y qué mínimo alcanzaría para unos 10 días. */
  function sugerido(a) {
    const desde = Date.now() - 30 * 86400000;
    const total = D().movimientos.filter(m => m.articuloId === a.id && m.tipo === 'salida' && m.motivo !== 'traslado' && Date.parse(m.fecha) >= desde).reduce((x, m) => x + num(m.cantidad), 0);
    if (!total) return null;
    const dia = total / 30;
    return { total, semana: Math.round(dia * 7 * 10) / 10, minimo: Math.max(1, Math.ceil(dia * 10)) };
  }
  const movsDe = a => D().movimientos.filter(m => m.articuloId === a.id).sort((x, y) => String(y.fecha).localeCompare(String(x.fecha)));
  /** La cantidad de un movimiento con su signo, como número: entrada suma, salida resta y un ajuste trae su propio signo. */
  const cantFirmada = m => (m.tipo === 'entrada' ? Math.abs(num(m.cantidad)) : m.tipo === 'salida' ? -Math.abs(num(m.cantidad)) : num(m.cantidad));
  const signoMov = m => (cantFirmada(m) > 0 ? '+' : cantFirmada(m) < 0 ? '-' : '') + Math.abs(num(m.cantidad));
  /* El historial del artículo: TODOS sus movimientos, de 30 en 30, cada uno con su porqué. Se puede ver también lo de las otras bodegas y cambiar el orden. */
  let histOtras = false, histOrden = 'nuevo';
  const pasoMov = (m, conBodega) => {
    const mia = bodegaMov(m), ped = bodegaPedidaMov(m);
    return { fecha: m.fecha, titulo: `${signoMov(m)} · ${MOTIVO_MOV[m.motivo] || m.motivo}`, quien: m.por,
      detalle: [conBodega && mia ? 'Bodega de ' + mia : '', textoTraslado(m), m.persona ? (m.tipo === 'salida' ? 'a ' : 'de ') + m.persona : '', m.proyecto, ped && ped !== mia ? `${m.motivo === 'compra' ? 'comprado' : 'pedido'} para ${ped}` : '',
        'quedan ' + num(m.saldo), m.nota, m.motivoBodega ? `${m.tipo === 'entrada' ? 'por qué llegó a' : 'por qué salió de'} otra bodega: ${m.motivoBodega}` : ''].filter(Boolean).join(' · ') };
  };
  function htmlHistArt(a) {
    const App = A(), hayOtras = gemelos(a).length > 0;
    const movs = histOtras ? movsDe(a).concat(gemelos(a).flatMap(movsDe)) : movsDe(a);
    const tl = App.lineaTiempo('art-' + a.id + (histOtras ? '|otras' : ''), movs.map(m => pasoMov(m, histOtras)), { orden: histOrden, n: 30, reiniciar: true });
    const selOrd = window.UI.selectDesp({
      etiqueta: 'Orden',
      id: 'invHistOrdenSel',
      aria: 'Orden del historial',
      actual: histOrden,
      attrs: `data-historden-sel="1" data-id="${esH(a.id)}"`,
      ops: [{ k: 'nuevo', t: 'Lo más nuevo primero' }, { k: 'viejo', t: 'Desde el comienzo' }]
    });
    const swOtras = hayOtras
      ? `<label class="switch-fila"><span class="switch-caja"><input type="checkbox" id="invHistOtras" data-histotras-sw="1" data-id="${esH(a.id)}"${histOtras ? ' checked' : ''}><span class="switch-riel" aria-hidden="true"></span></span><span>Ver también las otras bodegas</span></label>`
      : '';
    return `<div class="filtros-barra">${selOrd}${swOtras}</div>`
      + (tl.total ? `<p class="meta">${esH(`${tl.total} ${tl.total === 1 ? 'movimiento' : 'movimientos'}${tl.primera ? ' desde el ' + tl.primera : ''}`)}</p>${tl.ol}` : '<p class="meta">Sin movimientos.</p>');
  }
  const repintarHist = a => { const x = $('artHist'); if (x) { x.innerHTML = htmlHistArt(a); } return true; };
  function verArticulo(a) {
    if (a._hay || esProyecto()) {   // quien solo pide: si hay o no hay, dónde está y el botón para pedirlo (sin cantidades, precio ni historial)
      abrirAccion({ titulo: a.nombre, sub: [a.categoria, 'Bodega ' + bodegaDe(a)].filter(Boolean).join(' · '),
        campos: `<div class="row">${A().pill(a._hay ? (a.hay ? 'Hay' : 'No hay') : textoHay(a), a.hay ? 's-disco' : 's-peligro', a.hay ? 'check' : 'aviso')}</div><dl class="datos">${a.codigo ? `<dt>Código</dt><dd><span class="serial-chip">${esH(a.codigo)}</span></dd>` : ''}<dt>Bodega</dt><dd>${esH(bodegaDe(a))}</dd></dl>
          ${puedoPedirMaterial() ? `<div class="tarea-pie">${boton('pedirmat', 'Pedir de este artículo', 'mas', ` data-id="${esH(a.id)}"`, 'primary small')}</div>` : ''}` });
      return;
    }
    histOtras = false; histOrden = 'nuevo';
    const App = A(), e = estadoArt(a), sug = sugerido(a);
    const abierta = compraAbierta(a.id), clase = verAbc() ? abcDe().get(a.id) : null, ultC = ultimoConteoDe(a);
    const botones = (esBodega()
      ? [boton('entrada', 'Entrada', 'importar', ` data-id="${esH(a.id)}"`)].concat(num(a.cantidad) > 0 ? [boton('salida', 'Salida', 'entrega', ` data-id="${esH(a.id)}"`), boton('trasladar', 'Trasladar', 'entrega', ` data-id="${esH(a.id)}"`)] : [],   // sin existencias no hay qué sacar ni trasladar
        [boton('editart', 'Editar', 'lapiz', ` data-id="${esH(a.id)}"`)], gemelos(a).length < BODEGAS.length - 1 ? [boton('copiaart', 'Crear en otra bodega', 'mas', ` data-id="${esH(a.id)}"`)] : []).concat(abierta || !puedoPedirCompra() ? [] : [boton('pedir', 'Pedir compra', 'carrito', ` data-id="${esH(a.id)}"`)]).concat(e !== 'bien' && sobraEnOtras(a).length ? [botonesTraer(a)] : [])
      : puedoPedirMaterial() ? [boton('pedirmat', 'Pedir de este artículo', 'mas', ` data-id="${esH(a.id)}"`, 'primary small')] : [])
      .concat(veMovs() ? [boton('kardex', 'Kárdex', 'historial', ` data-id="${esH(a.id)}"`)] : []);
    abrirAccion({
      titulo: a.nombre, sub: [a.categoria, 'Bodega ' + bodegaDe(a), a.ubicacion].filter(Boolean).join(' · '),
      campos: `<div class="row">${App.pill(EST_ART[e][0], EST_ART[e][1])}${abierta ? App.pill('Compra en curso: ' + EST_CO[abierta.estado][0].toLowerCase(), 's-listo', 'carrito') : ''}</div>
        <dl class="datos">${a.codigo ? `<dt>Código</dt><dd><span class="serial-chip">${esH(a.codigo)}</span></dd>` : ''}<dt>Bodega</dt><dd>${esH(bodegaDe(a))}${a.ubicacion ? ' · ' + esH(a.ubicacion) : ''}</dd><dt>Hay</dt><dd><b>${esH(cantTxt(a.cantidad, a.unidad))}</b></dd>${gemelos(a).length ? `<dt>En otras bodegas</dt><dd>${esH(gemelos(a).map(x => `${bodegaDe(x)} ${num(x.cantidad)}`).join(', '))}</dd>` : ''}<dt>Mínimo y máximo</dt><dd>${esH(num(a.minimo))} y ${esH(num(a.maximo))}</dd>
          <dt>Precio aprox.</dt><dd>${esH(App.cop(a.costo))} por ${esH(SINGULAR[a.unidad] || 'unidad')}</dd><dt>Proveedor</dt><dd>${esH(a.proveedor || 'Sin dato')}</dd>${clase && clase.clase ? `<dt>Clase ABC</dt><dd><span class="abc abc-${clase.clase}">${clase.clase}</span> <span class="meta">${clase.valor ? `salieron ${esH(App.cop(clase.valor))} en 90 días (el ${esH(Math.round(clase.pct * 100))} % del total)` : 'no salió nada en 90 días'}</span></dd>` : ''}${ultC ? `<dt>Último conteo</dt><dd>${esH(A().fechaCorta(ultC))}</dd>` : ''}</dl>
        ${veMovs() && sug ? `<div class="note">En los últimos 30 días salieron ${esH(num(sug.total))} (unas ${esH(sug.semana)} por semana). Un mínimo de ${esH(sug.minimo)} alcanza para unos 10 días.${sug.minimo > num(a.minimo) ? ` <b>Tu mínimo (${esH(num(a.minimo))}) está bajo.</b>` : ' Tu mínimo está bien.'}</div>` : ''}
        ${botones.length ? `<div class="tarea-pie">${botones.join('')}</div>` : ''}
        ${veMovs() ? `<div class="section-label">Historial completo</div><div id="artHist">${htmlHistArt(a)}</div>` : ''}`
    });
  }
  /** Kárdex: todas las entradas y salidas de un artículo, con su saldo, y el Excel de ese artículo. */
  function kardex(a) {
    const App = A(), movs = movsDe(a), cop = App.cop, sinDato = '<span class="meta">sin dato</span>';
    // Un artículo puede tener cientos de movimientos: se muestran de 50 en 50. Los movimientos viejos, de antes del kárdex con plata, no traen valores.
    const pg = UI.pagina('kardex-' + a.id, movs.map(m => `<tr><td>${esH(App.fechaCorta(m.fecha))}</td><td>${esH(MOTIVO_MOV[m.motivo] || m.motivo)}<span class="meta">${esH([m.persona, m.proyecto, m.por].filter(Boolean).join(' · '))}</span></td><td class="num">${esH(signoMov(m))}</td><td class="num">${m.valor == null ? sinDato : `${esH((m.tipo === 'salida' || (m.tipo === 'ajuste' && num(m.cantidad) < 0) ? '-' : '') + cop(m.valor))}<span class="meta">a ${esH(cop(m.costoUnit))} c/u</span>`}</td><td class="num">${esH(num(m.saldo))}${m.valorSaldo == null ? '' : `<span class="meta">${esH(cop(m.valorSaldo))}</span>`}</td></tr>`), { reiniciar: true });
    abrirAccion({
      titulo: `Kárdex: ${a.nombre} (Bodega ${bodegaDe(a)})`, sub: `Hay ${cantTxt(a.cantidad, a.unidad)}, que valen ${cop(num(a.cantidad) * num(a.costo))} (costo promedio ${cop(a.costo)} por unidad). Cada entrada y salida con su valor y lo que quedó.`,
      campos: `<div class="row">${boton('excelkardex', 'Descargar Excel de este artículo', 'excel', ` data-id="${esH(a.id)}"`, 'primary small')}</div>` +
        (movs.length ? `<table class="lineas-tabla kardex-tabla"><thead><tr><th>Fecha</th><th>Movimiento</th><th>Cant.</th><th>Valor</th><th>Quedó</th></tr></thead><tbody>${pg.html}</tbody></table>${pg.mas}` : '<p class="meta">Sin movimientos.</p>')
    });
  }
  async function descargarKardex(b, a) {
    b.disabled = true;
    try {
      const hojas = [];
      const filas = movsDe(a).reverse().map(m => ({ Fecha: fechaLocal(m.fecha, true), Bodega: bodegaMov(m), Movimiento: m.tipo, Motivo: MOTIVO_MOV[m.motivo] || m.motivo, Cantidad: cantFirmada(m), 'Costo unitario': m.costoUnit == null ? '' : num(m.costoUnit), Valor: m.valor == null ? '' : (cantFirmada(m) < 0 ? -1 : 1) * num(m.valor), Quedó: num(m.saldo), 'Valor que quedó': m.valorSaldo == null ? '' : num(m.valorSaldo), Persona: m.persona, Proyecto: m.proyecto, Registró: m.por, Nota: m.nota }));
      hojas.push(window.Excel.deObjetos('Kárdex', `Kárdex: ${a.nombre} (Bodega ${bodegaDe(a)})`, `Cada entrada y salida con su valor y lo que quedó. Hoy hay ${cantTxt(a.cantidad, a.unidad)}, que valen ${A().cop(num(a.cantidad) * num(a.costo))} (costo promedio ${A().cop(a.costo)}). Los movimientos viejos no traen valores. Generado el ${A().hoyISO()}.`, filas));
      await window.Excel.descargar({ archivo: `Kardex ${String(a.nombre).slice(0, 40)} ${A().hoyISO()}`, hojas });
      A().toast('Listo: Excel descargado');
    } catch (e) { A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.'); }
    finally { b.disabled = false; }
  }
  /* ---------- conteo físico: por bodega, a ciegas y con borrador en el teléfono ----------
     Pasos: 1) escoger bodega y categoría, 2) contar (la app no dice cuánto cree que hay), 3) revisar las diferencias y guardar. */
  let conteoEst = null;
  const LS_CONTEO = b => 'conteo.' + b;
  const correoConteo = () => String((persona() && persona().correo) || '').toLowerCase();
  const leerBorrador = b => {
    try {
      const j = JSON.parse(localStorage.getItem(LS_CONTEO(b)) || 'null');
      if (!j || typeof j !== 'object' || !j.vals || typeof j.vals !== 'object') return null;
      // Un borrador de hace más de un día ya no sirve (el stock cambió): se descarta solo.
      if (j.en && Date.now() - Date.parse(j.en) > 864e5) { localStorage.removeItem(LS_CONTEO(b)); return null; }
      if (j.quien && j.quien !== correoConteo()) return null;
      const vals = Object.fromEntries(Object.entries(j.vals).filter(([, v]) => /^\d{1,9}$/.test(String(v))).map(([k, v]) => [k, String(v)]));
      return Object.keys(vals).length ? { vals, en: String(j.en || ''), quien: j.quien || '' } : null;
    } catch (e) { return null; }
  };
  const guardarBorrador = b => {
    // Si se cuentan solo algunos artículos, lo escrito antes de otros artículos de la bodega se conserva.
    const vals = Object.assign({}, (leerBorrador(b) || { vals: {} }).vals);
    $('acCampos').querySelectorAll('input[data-art]').forEach(i => { if (i.value.trim() !== '') vals[i.dataset.art] = i.value.trim(); else delete vals[i.dataset.art]; });
    try { if (Object.keys(vals).length) localStorage.setItem(LS_CONTEO(b), JSON.stringify({ vals, en: new Date().toISOString(), quien: correoConteo() })); else localStorage.removeItem(LS_CONTEO(b)); } catch (e) {}
  };
  const borrarBorrador = b => { try { localStorage.removeItem(LS_CONTEO(b)); } catch (e) {} };
  /** Al terminar un conteo de solo algunos artículos, se quita del borrador lo de ellos y se guarda lo demás. */
  const quitarDeBorrador = (b, ids) => {
    const br = leerBorrador(b); if (!br) return;
    ids.forEach(id => { delete br.vals[id]; });
    try { if (Object.keys(br.vals).length) localStorage.setItem(LS_CONTEO(b), JSON.stringify({ vals: br.vals, en: br.en, quien: br.quien || correoConteo() })); else localStorage.removeItem(LS_CONTEO(b)); } catch (e) {}
  };
  /** Último ajuste por conteo de una bodega. Si un conteo cuadró del todo no deja ajustes, así que no cuenta aquí. */
  function ultimoAjusteConteo(b) {
    const fs = D().movimientos.filter(m => m.motivo === 'conteo' && bodegaMov(m) === b).map(m => String(m.fecha)).sort();
    return fs.length ? fs[fs.length - 1] : '';
  }
  const textoUltimosAjustes = () => BODEGAS.map(b => { const f = ultimoAjusteConteo(b); return `${b}: ${f ? A().hace(f) : 'nunca'}`; }).join(' · ');

  function conteo(bodIni) {
    const bod0 = BODEGAS.includes(bodIni) ? bodIni : (BODEGAS.includes(sub.bodega) ? sub.bodega : BODEGAS[0]);
    abrirAccion({
      titulo: 'Conteo físico', sub: 'Escoge en qué bodega vas a contar. Cuentas sin ver lo que dice la app.',
      campos: campoSel('acBod', 'Bodega', BODEGAS.map(b => [b, b]), bod0) + '<div class="field"><label for="acCat">Categoría</label><select id="acCat"></select></div><div id="acBorrador"></div>' +
        `<p class="meta">Último ajuste por conteo: ${esH(textoUltimosAjustes())}</p>`,
      primario: 'Empezar a contar', icono: 'tarea',
      ops: () => { conteoContar(valor('acBod'), valor('acCat')); return null; }
    });
    A().vigilar('shAccion', () => null);   // escoger bodega no es algo que se pierda
    const refrescar = () => {
      const b = valor('acBod'), previa = valor('acCat');
      const cats = Array.from(new Set(articulos().filter(a => bodegaDe(a) === b).map(a => a.categoria).filter(Boolean))).sort((x, y) => String(x).localeCompare(String(y)));
      $('acCat').innerHTML = [['', 'Todas las categorías']].concat(cats.map(c => [c, c])).map(([v, tx]) => `<option value="${esH(v)}"${v === previa ? ' selected' : ''}>${esH(tx)}</option>`).join('');
      const br = leerBorrador(b), n = br ? Object.keys(br.vals).length : 0;
      $('acBorrador').innerHTML = br ? `<div class="note">Tienes un conteo sin terminar de ${esH(b)} (${n} ${n === 1 ? 'cantidad escrita' : 'cantidades escritas'}${br.en ? ', ' + esH(A().hace(br.en)) : ''}). Al empezar sigues donde ibas.</div><div class="acc-rap">${boton('borrarborrador', 'Empezar de cero (borra lo escrito)', 'borrar', ` data-bod="${esH(b)}"`, 'ghost small')}</div>` : '';
      window.llenarIconos($('acBorrador'));
    };
    $('acBod').onchange = refrescar; refrescar();
  }
  function conteoContar(bod, cat, solo) {
    if (!BODEGAS.includes(bod)) return fallar('Escoge una de las 3 bodegas.', 'acBod');
    const arts = articulos().filter(a => bodegaDe(a) === bod && (!cat || a.categoria === cat) && (!solo || solo.includes(a.id)))
      .sort((a, b) => String(a.ubicacion).localeCompare(String(b.ubicacion), 'es', { numeric: true }) || String(a.nombre).localeCompare(String(b.nombre)));
    if (!arts.length) return fallar('No hay artículos en esa bodega y categoría.', 'acCat');
    const br = leerBorrador(bod), vals = (br || { vals: {} }).vals, deBorrador = !!br && arts.some(a => vals[a.id] != null);
    conteoEst = { bod, cat, solo: solo || null, ids: arts.map(a => a.id), conteos: {}, revisado: '' };
    abrirAccion({
      titulo: `Conteo físico: ${bod}${cat ? ' · ' + cat : ''}${solo ? ' · los de hoy' : ''}`, sub: 'Cuenta en los estantes y escribe cuánto hay de verdad. La app no dice cuánto cree que hay, para que cuentes sin pistas. Deja en blanco lo que no contaste. Lo que escribes se guarda en este teléfono.',
      campos: botonEscanear('conteo') + (deBorrador ? `<div class="note">Estas cantidades vienen de un conteo sin terminar${br.en ? ' (' + esH(A().hace(br.en)) + ')' : ''}. Revísalas antes de guardar.</div>` : '') + `<div class="conteo">${arts.map(a => `<div class="conteo-f"><label for="cn-${esH(a.id)}">${esH(a.nombre)}<span class="meta">${esH([a.categoria, a.ubicacion, a.unidad].filter(Boolean).join(' · '))}</span></label><input id="cn-${esH(a.id)}" data-art="${esH(a.id)}" type="number" inputmode="numeric" min="0" step="1" placeholder="Contado" value="${esH(vals[a.id] == null ? '' : vals[a.id])}"></div>`).join('')}</div>`,
      primario: 'Revisar', icono: 'check',
      ops: () => {
        const filas = Array.from($('acCampos').querySelectorAll('input[data-art]')).filter(i => i.value.trim() !== '');
        if (!filas.length) return fallar('Escribe al menos una cantidad contada.');
        const mala = filas.find(i => !/^\d+$/.test(i.value.trim()));
        if (mala) return fallar('Las cantidades deben ser números enteros, 0 o más.', mala.id);
        conteoEst.conteos = Object.fromEntries(filas.map(i => [i.dataset.art, Number(i.value.trim())]));
        conteoRevisar();
        return null;
      }
    });
    // Lo escrito ya queda guardado en el teléfono: cerrar esta hoja no pierde nada, así que no pregunta «¿Salir sin guardar?».
    A().vigilar('shAccion', () => null);
    $('acCampos').oninput = e => { if (e.target.matches && e.target.matches('input[data-art]')) guardarBorrador(bod); };
  }
  const difsDeConteo = () => conteoEst.ids.filter(id => id in conteoEst.conteos).map(id => artPorId(id)).filter(Boolean)
    .map(a => ({ a, contado: conteoEst.conteos[a.id], antes: num(a.cantidad), dif: conteoEst.conteos[a.id] - num(a.cantidad) }));
  function conteoRevisar() {
    const e = conteoEst, filas = difsDeConteo(), difs = filas.filter(x => x.dif !== 0), sin = e.ids.length - filas.length;
    e.revisado = JSON.stringify(difs.map(x => [x.a.id, x.antes]));
    const fila = x => `<div class="conteo-r${x.dif ? ' difiere' : ''}"><span class="cr-n">${esH(x.a.nombre)}<span class="meta">${esH([x.a.ubicacion, x.a.unidad].filter(Boolean).join(' · '))}</span></span><span class="cr-v"><span class="meta">Contaste</span><b class="num">${x.contado}</b></span><span class="cr-v"><span class="meta">La app decía</span><b class="num">${x.antes}</b></span><span class="cr-d num">${x.dif ? (x.dif > 0 ? '+' : '') + x.dif : 'Cuadra'}</span></div>`;
    abrirAccion({
      titulo: `Revisar el conteo: ${e.bod}`, sub: difs.length ? `Contaste ${filas.length} ${filas.length === 1 ? 'artículo' : 'artículos'}: ${difs.length} no ${difs.length === 1 ? 'cuadra' : 'cuadran'} con la app.` : `Contaste ${filas.length} ${filas.length === 1 ? 'artículo' : 'artículos'}: todo cuadra con la app.`,
      campos: `<div class="conteo-rev">${filas.slice().sort((a, b) => (b.dif !== 0) - (a.dif !== 0)).map(fila).join('')}</div>` + (sin ? `<p class="meta">Sin contar: ${sin}. Esos no se cambian.</p>` : '') +
        (difs.length ? campoTxt('acMotivo', 'Motivo de las diferencias', '', 'Ej: se usaron sin registrar en la reunión', 160) : '') + `<div class="acc-rap">${boton('volverconteo', 'Volver a contar', 'atras', '', 'ghost small')}</div>`,
      primario: 'Guardar conteo', icono: 'check', porLotes: true, listo: 'Listo: conteo guardado.', alGuardar: () => (e.solo || e.cat ? quitarDeBorrador(e.bod, Object.keys(e.conteos)) : borrarBorrador(e.bod)),   // por categoría: solo se quita lo guardado; lo contado de otras categorías se conserva
      ops: () => {
        const ahora = difsDeConteo().filter(x => x.dif !== 0);
        if (JSON.stringify(ahora.map(x => [x.a.id, x.antes])) !== e.revisado) { conteoRevisar(); fallar('Mientras revisabas cambió la cantidad de algún artículo. Revisa otra vez.'); return null; }
        if (ahora.length && !valor('acMotivo')) return fallar(`Hay ${ahora.length} ${ahora.length === 1 ? 'diferencia' : 'diferencias'}: escribe el motivo.`, 'acMotivo');
        accion.listo = ahora.length ? `Listo: conteo guardado. Se ajustaron ${ahora.length} ${ahora.length === 1 ? 'artículo' : 'artículos'}.` : 'Listo: conteo guardado. Todo cuadra con la app.';
        // Cada artículo contado, cuadre o no, queda con la fecha de hoy como su último conteo (así se sabe cuándo le toca de nuevo).
        const hoyC = A().hoyISO(), cuadran = difsDeConteo().filter(x => x.dif === 0).map(x => ['mezclar', 'articulos', x.a.id, { ultimoConteo: hoyC }]);
        if (!ahora.length) return cuadran;
        return ahora.flatMap(x => { const o = mover(x.a, x.dif, { articuloId: x.a.id, articulo: x.a.nombre, tipo: 'ajuste', motivo: 'conteo', cantidad: x.dif, saldo: x.contado, nota: valor('acMotivo') }); o[0][3].ultimoConteo = hoyC; return o; }).concat(cuadran, [aviso('jefe', 'Conteo con diferencias', `${persona().nombre} contó la bodega de ${e.bod}: ${ahora.length} ${ahora.length === 1 ? 'artículo no cuadró' : 'artículos no cuadraron'} (${valor('acMotivo')}).`, false, e.bod)]);
      }
    });
  }

  /* ---------- Excel del resumen ---------- */
  const cargarXlsx = () => window.ExcelBD.cargarXlsx();
  const fechaLocal = (...a) => window.UI.fechaLocal(...a);
  function filasExcelCompra(compras) {
    return compras.flatMap(c => {
      const movs = movsDeCompra(c), recepcion = new Map((c.recepcion || []).map(l => [l.i, l]));
      return lineasDe(c).map((l, i) => {
        const recibo = recepcion.get(i), entradas = movsDeLinea(movs, l, i);
        const recibido = recibo?.cantidad ?? (c.estado === 'recibido' && vaABodega(l) && veMovs()
          ? entradas.reduce((n, m) => n + cantidadDeLinea(m, i), 0) : '');
        return { Compra: c.id, Línea: i + 1, Artículo: l.que, Cantidad: l.cantidad,
          Unidad: num(l.cantidad) === 1 ? SINGULAR[l.unidad] || l.unidad : l.unidad,
          'Valor aprox.': l.valor, 'Bodega pedida': bodegaLinea(l), Recibido: recibido,
          'Llegó a': recibo?.bodega || entradas.map(bodegaMov).filter(Boolean).join(', '), Proyecto: c.proyecto || '' };
      });
    });
  }
  function filasExcelSolicitud(pedidos) {
    return pedidos.flatMap(s => lineasSolicitud(s).map((l, i) => ({
      Pedido: s.id, Línea: i + 1, Artículo: l.articulo, Cantidad: cantLinea(l), Entregado: Math.max(0, num(l.entregado)),
      Unidad: cantLinea(l) === 1 ? SINGULAR[l.unidad] || l.unidad : l.unidad, Estado: l.estado,
      'Bodega pedida': bodegaSol(s), 'Salió de': l.bodegaSurte || '', Proyecto: s.proyecto || '', Nota: l.nota || '', Motivo: l.motivo || ''
    })));
  }
  async function descargarExcel(b) {
    b.disabled = true;
    try {
      const d = D(), hojas = [], gen = `Generado el ${A().hoyISO()}.`;
      const TIT = { Bodega: ['Bodega: lo que hay en cada bodega', 'Cuánto hay de cada artículo en Riohacha, Guamal y Bogotá, su estado y su valor.'], Movimientos: ['Movimientos de la bodega', 'Cada entrada, salida y ajuste, del más nuevo al más viejo.'],
        Compras: ['Compras', 'Todas las compras: quién pidió, quién autorizó, cuánto costó y en qué va.'], Proveedores: ['Proveedores', 'A quién se le compra: NIT, contacto, compras hechas y lo que se le ha pagado este año.'], 'Pedidos de material': ['Pedidos de material', 'Lo que pidió cada persona a la bodega y si se entregó.'] };
      const hoja = (nombre, filas) => hojas.push(window.Excel.deObjetos(nombre, TIT[nombre][0], `${TIT[nombre][1]} ${gen}`, filas));
      hoja('Bodega', articulos().map(a => ({ Bodega: bodegaDe(a), Artículo: a.nombre, Código: a.codigo || '', Categoría: a.categoria, Cantidad: num(a.cantidad), Unidad: a.unidad, Mínimo: num(a.minimo), Máximo: num(a.maximo), Estado: EST_ART[estadoArt(a)][0], Ubicación: a.ubicacion, 'Precio aprox.': num(a.costo), 'Valor en bodega': num(a.cantidad) * num(a.costo), Proveedor: a.proveedor })));
      hoja('Movimientos', d.movimientos.slice().sort((x, y) => String(y.fecha).localeCompare(String(x.fecha))).map(m => ({ Fecha: fechaLocal(m.fecha, true), Bodega: bodegaMov(m), Artículo: m.articulo, Tipo: m.tipo, Motivo: MOTIVO_MOV[m.motivo] || m.motivo, Cantidad: cantFirmada(m), Saldo: num(m.saldo), 'Costo unitario': m.costoUnit == null ? '' : num(m.costoUnit), Valor: m.valor == null ? '' : (cantFirmada(m) < 0 ? -1 : 1) * num(m.valor), 'Valor que quedó': m.valorSaldo == null ? '' : num(m.valorSaldo), Persona: m.persona, Proyecto: m.proyecto, Registró: m.por, Nota: m.nota,
        'Traslado: otra bodega': BODEGAS.includes(m.bodegaOtra) ? m.bodegaOtra : '', 'Pedido para': bodegaPedidaMov(m), 'Motivo de la bodega': m.motivoBodega || '' })));
      hoja('Compras', d.compras.map(c => ({ Qué: c.que, Cantidad: num(c.cantidad), Unidad: c.unidad, Categoría: c.categoria, Estado: (EST_CO[c.estado] || [c.estado])[0], Pidió: c.pide, Autoriza: c.autoriza, 'Valor aprox.': num(c.valorAprox), 'Valor pagado': num(c.valorReal), Proveedor: c.proveedor, 'Fecha pedido': c.fechaPedido, 'Fecha compra': c.fechaCompra, 'Para qué': c.paraQue, 'Bodega destino': bodegasCompra(c).join(' y ') || (lineasDe(c).some(l => l.articuloId) ? '' : 'No va a bodega') })));
      if (veProv()) hoja('Proveedores', provs().map(p => { const st = statsProv(p); return { Proveedor: p.nombre, NIT: p.nit, Contacto: p.contacto, Teléfono: p.telefono, Correo: p.correo, 'Compras hechas': st.n, 'Pagado este año': st.anio, 'Última compra': st.ultima, Nota: p.nota }; }));
      hoja('Pedidos de material', d.solicitudes.map(s => ({ Fecha: fechaLocal(s.fecha, false), 'Bodega pedida': bodegaSol(s), Artículo: s.articulo, Cantidad: num(s.cantidad), Pidió: s.pide, 'Para qué': s.paraQue, Proyecto: s.proyecto, Estado: (EST_SOL[s.estado] || [s.estado])[0], Entregó: s.entregadaPor, Motivo: s.motivo,
        'Salió de': bodegaSurteDe(s), 'Motivo de la bodega': s.motivoBodega || '' })));
      hojas.push(window.Excel.deObjetos('Líneas de compras', 'Artículos de cada compra', gen, filasExcelCompra(d.compras)));
      hojas.push(window.Excel.deObjetos('Líneas de pedidos', 'Artículos de cada pedido', gen, filasExcelSolicitud(d.solicitudes)));
      await window.Excel.descargar({ archivo: `Inventario ${A().hoyISO()}`, hojas });
      A().toast('Listo: Excel descargado');
    } catch (e) { A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.'); }
    finally { b.disabled = false; }
  }


  /* ---------- Existencias como base de datos en Excel ----------
     «Descargar base de datos» baja una fila por artículo con su código (ID). Se cambia en Excel y se sube con «Subir Excel»:
     la app muestra primero qué agregaría, cambiaría o eliminaría, y solo guarda cuando se toca «Guardar».
     Reglas: sin código = artículo nuevo · con código y datos distintos = cambio · «Eliminar» en la columna Acción = se elimina (solo la Jefe).
     Lo que se deja vacío en un artículo que ya existe se queda como está. La cantidad solo cambia con «Cantidad real (conteo)» y deja su movimiento. */
  const normEx = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const COL_EX = [['id', 'id'], ['codigo', 'codigo'], ['accion', 'accion'], ['bodega', 'bodega'], ['articulo', 'nombre'], ['nombre', 'nombre'], ['categoria', 'categoria'], ['unidad', 'unidad'], ['cantidad hoy', 'hoy'], ['cantidad real', 'real'],
    ['minimo', 'minimo'], ['maximo', 'maximo'], ['ubicacion', 'ubicacion'], ['precio', 'costo'], ['proveedor', 'proveedor']];
  const colEx = t => { const n = normEx(t), m = COL_EX.find(([k]) => n === k || n.startsWith(k + ' ')); return m ? m[1] : ''; };
  // Texto limpio (sin caracteres raros); el apostrofo con que Excel protege un texto que empieza con = + - @ se quita.
  const txtEx = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'(?=[=+\-@])/, '').slice(0, max);
  /** Número entero de una celda: null si está vacía, NaN si no es un entero. Acepta $ y puntos o comas de miles. */
  function numEx(v) {
    if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? v : NaN;   // un -5 en el Excel no es una cantidad ni un precio
    const t = String(v == null ? '' : v).replace(/[\s$]/g, '');
    if (t === '') return null;
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
    if (/^\d{1,3}(,\d{3})+$/.test(t)) return Number(t.replace(/,/g, ''));
    return /^\d+$/.test(t) ? Number(t) : NaN;
  }
  const ETIQ_EX = { nombre: 'Nombre', codigo: 'Código', categoria: 'Categoría', unidad: 'Unidad', minimo: 'Mínimo', maximo: 'Máximo', ubicacion: 'Ubicación', costo: 'Precio', proveedor: 'Proveedor' };
  window.addEventListener('app:persona-cambio', () => {
    filtroGerente = {}; previaEx = null; errorEx = ''; accion = null; cotizaciones = []; fotoFactura = ''; fotoFacturaInfo = null; conteoEst = null; vistos = {}; preparando = 0;
    Object.assign(sub, { movimientos: 'todos', solicitudes: 'pendiente', compras: 'curso', bodega: 'todas', bodMov: 'todas', bodSol: 'todas', bodCom: 'todas', bodCon: 'todas', bodHacer: 'todas', bodRes: 'todas', perRes: 'mes', diaRes: '', desdeRes: '', hastaRes: '' });
    detReg = null;
    const q = $('qInventario'); if (q) q.value = '';
  });
  let previaEx = null, errorEx = '', aplicandoEx = false;   // previaEx: { crudas } = las filas del Excel, esperando el «Guardar»

  /** Convierte las filas del Excel en filas ya revisadas: cada una trae lo que se haría o lo que está mal. Se vuelve a calcular con los datos de ahora. */
  function entenderEx(crudas) {
    const cop = A().cop, arts = articulos(), vistos = new Set();
    const buscar = (lista, t) => lista.find(x => normEx(x) === normEx(t));
    const filas = crudas.map((crudo, i) => {
      const f = {};
      Object.keys(crudo).forEach(k => { const c = colEx(k); if (c && String(f[c] == null ? '' : f[c]).trim() === '') f[c] = crudo[k]; });
      const errores = [], avisos = [], cambios = [], acc = normEx(f.accion);
      const r = { fila: crudo.__fila || i + 2, tipo: '', id: txtEx(f.id, 60), nombre: '', bodega: '', datos: {}, real: null, a: null, cambios, errores, avisos, omitida: '' };
      if (acc.startsWith('ejemplo')) { r.omitida = 'ejemplo'; return r; }
      const a = r.id ? artPorId(r.id) : null; r.a = a;
      r.nombre = txtEx(f.nombre, 80) || (a ? a.nombre : '');
      if (acc !== '' && !['agregar', 'cambiar', 'eliminar'].includes(acc)) { errores.push(`No entendí la acción «${txtEx(f.accion, 20)}». Usa Agregar, Cambiar o Eliminar (o déjala vacía).`); return r; }
      if (r.id && !a) { errores.push(`El código ${r.id} no está en la app (¿lo eliminaron?). Para agregarlo como nuevo, deja el código vacío.`); return r; }
      if (!r.id && (acc === 'cambiar' || acc === 'eliminar')) { errores.push(`«${acc === 'cambiar' ? 'Cambiar' : 'Eliminar'}» necesita el código de la fila (columna ID).`); return r; }
      if (r.id && acc === 'agregar') { errores.push('Ese artículo ya está en la app (tiene código). Para cambiarlo, deja la acción vacía o escribe «Cambiar».'); return r; }
      if (r.id && vistos.has(r.id)) { errores.push('El código está repetido en el Excel.'); return r; }
      if (r.id) vistos.add(r.id);
      if (acc === 'eliminar') {
        r.tipo = 'eliminar';
        if (!esJefe()) errores.push('Desde el Excel no se eliminan artículos.');
        else if (compraAbierta(r.id)) errores.push('Tiene una compra en curso. Termínala antes de eliminarlo.');
        else if (D().solicitudes.some(s => pedidoAbierto(s) && lineasSolicitud(s).some(l => l.articuloId === r.id && faltaSol(l)))) errores.push('Tiene pedidos de material esperando. Entrégalos o ciérralos antes.');
        else avisos.push('Se elimina el artículo. Sus movimientos quedan en el historial.');
        return r;
      }
      const nuevo = !a; r.tipo = nuevo ? 'agregar' : 'cambiar';
      const v = nuevo ? { ubicacion: '', proveedor: '', codigo: '' } : { nombre: a.nombre, codigo: a.codigo || '', categoria: a.categoria, unidad: a.unidad, minimo: num(a.minimo), maximo: num(a.maximo), ubicacion: a.ubicacion || '', costo: num(a.costo), proveedor: a.proveedor || '' };
      v.nombre = r.nombre;
      if (!v.nombre) errores.push('Falta el nombre del artículo.');
      else if (v.nombre !== (a && a.nombre) && /^[=+\-@]/.test(v.nombre)) errores.push('El nombre no puede empezar con = + - ni @.');
      let bod = a ? bodegaDe(a) : '';
      const tb = txtEx(f.bodega, 20);
      if (tb !== '') {
        const ok = buscar(BODEGAS, tb);
        if (!ok) errores.push(`No entendí la bodega «${tb.slice(0, 20)}». Usa Riohacha, Guamal o Bogotá.`);
        else if (a && ok !== bod) errores.push(`El Excel no cambia un artículo de bodega (hoy está en ${bod}). Para moverlo usa «Trasladar» en la app.`);
        else bod = ok;
      } else if (nuevo) errores.push('Falta la bodega (Riohacha, Guamal o Bogotá).');
      r.bodega = bod;
      const lista = (k, opciones, rotulo) => {
        const t = txtEx(f[k], 30);
        if (t === '') { if (nuevo) errores.push(`Falta ${rotulo}.`); return; }
        const ok = buscar(opciones, t);
        if (ok) v[k] = ok; else errores.push(`No entendí ${rotulo} «${t.slice(0, 24)}». Usa una de la lista.`);
      };
      lista('categoria', CATEGORIAS, 'la categoría'); lista('unidad', UNIDADES, 'la unidad');
      ['minimo', 'maximo', 'costo'].forEach(k => {
        const n = numEx(f[k]), rotulo = { minimo: 'el mínimo', maximo: 'el máximo', costo: 'el precio' }[k];
        if (n === null) { if (nuevo) errores.push(`Falta ${rotulo}.`); } else if (Number.isNaN(n)) errores.push(`${rotulo[0].toUpperCase() + rotulo.slice(1)} debe ser un número entero, 0 o más, sin letras.`); else v[k] = n;
      });
      // Código de barras (opcional): se guarda en mayúsculas y sin guiones ni espacios («BOT-040» queda BOT040). Vacío en un artículo que ya existe: se queda el que tiene.
      const tc = txtEx(f.codigo, 40);
      if (tc !== '') { const cc = normCod(tc); if (/^[A-Z0-9]{3,30}$/.test(cc)) v.codigo = cc; else errores.push(`El código «${tc.slice(0, 24)}» no sirve: lleva de 3 a 30 letras o números, sin espacios ni guiones.`); }
      const u = txtEx(f.ubicacion, 80); if (u) v.ubicacion = u;
      const p = txtEx(f.proveedor, 60); if (p) v.proveedor = p;
      const real = numEx(f.real);
      if (Number.isNaN(real)) errores.push('La cantidad real debe ser un número entero, 0 o más.');
      if (!errores.length && (nuevo || v.minimo !== num(a.minimo) || v.maximo !== num(a.maximo)) && !(v.maximo > v.minimo)) errores.push('El máximo debe ser mayor que el mínimo.');
      if (errores.length) return r;
      Object.keys(ETIQ_EX).forEach(k => {
        if (nuevo) { r.datos[k] = v[k]; return; }
        if (v[k] === (k === 'minimo' || k === 'maximo' || k === 'costo' ? num(a[k]) : (a[k] || ''))) return;
        if (k === 'codigo' && !v[k]) return;
        r.datos[k] = v[k];
        cambios.push(`${ETIQ_EX[k]}: ${k === 'costo' ? cop(a.costo) : (a[k] == null || a[k] === '' ? '(vacío)' : a[k])} → ${k === 'costo' ? cop(v[k]) : v[k]}`);
      });
      if (nuevo) r.datos.bodega = bod;
      if (nuevo) cambios.push(`Bodega ${bod} · ${v.categoria} · ${v.unidad} · mínimo ${v.minimo}, máximo ${v.maximo} · ${cop(v.costo)} c/u`);
      if (real !== null && (nuevo ? real > 0 : real !== num(a.cantidad))) { r.real = real; cambios.push(nuevo ? `Cantidad inicial: ${real}` : `Cantidad: ${num(a.cantidad)} → ${real} (ajuste por conteo)`); }
      if (!nuevo && !cambios.length) r.omitida = 'igual';
      return r;
    });
    // Los nombres no se pueden repetir, contando lo que cambia el mismo Excel.
    const quita = new Set(filas.filter(x => x.tipo === 'eliminar' && !x.errores.length).map(x => x.id));
    const renombra = new Map(filas.filter(x => x.tipo === 'cambiar' && !x.errores.length && x.datos.nombre).map(x => [x.id, x.datos.nombre]));
    const cuenta = new Map(), clave = (b, n) => `${b}|${normNom(n)}`, sumar = (b, n) => { const k = clave(b, n); cuenta.set(k, (cuenta.get(k) || 0) + 1); };
    arts.filter(a => !quita.has(a.id)).forEach(a => sumar(bodegaDe(a), renombra.get(a.id) || String(a.nombre)));
    filas.filter(x => x.tipo === 'agregar' && !x.errores.length).forEach(x => sumar(x.bodega, x.datos.nombre));
    filas.forEach(x => { if (!x.errores.length && x.datos.nombre && cuenta.get(clave(x.bodega, x.datos.nombre)) > 1) x.errores.push(`Ya hay un artículo con ese nombre en la bodega de ${x.bodega} (en la app o repetido en el Excel; no cuentan las tildes, las mayúsculas ni los espacios de más).`); });
    // Un código de barras tampoco se repite dentro de la misma bodega.
    const codCuenta = new Map(), kc = (b, c) => `${b}|${c}`, sumarC = (b, c) => { if (c) codCuenta.set(kc(b, c), (codCuenta.get(kc(b, c)) || 0) + 1); };
    const nuevoCod = new Map(filas.filter(x => x.tipo === 'cambiar' && !x.errores.length && x.datos.codigo).map(x => [x.id, x.datos.codigo]));
    arts.filter(a => !quita.has(a.id)).forEach(a => sumarC(bodegaDe(a), nuevoCod.get(a.id) || normCod(a.codigo)));
    filas.filter(x => x.tipo === 'agregar' && !x.errores.length).forEach(x => sumarC(x.bodega, x.datos.codigo));
    filas.forEach(x => { if (!x.errores.length && x.datos.codigo && codCuenta.get(kc(x.bodega, x.datos.codigo)) > 1) x.errores.push(`El código ${x.datos.codigo} ya lo tiene otro artículo en la bodega de ${x.bodega} (en la app o repetido en el Excel).`); });
    return filas;
  }

  async function leerExcelExistencias(archivo) {
    if (!archivo) return null;
    if (archivo.size > 1048576) throw new Error('El archivo pesa mucho. Usa uno de menos de 1 MB.');
    if (!/\.(xlsx|xls|csv)$/i.test(archivo.name)) throw new Error('Sube un archivo de Excel (.xlsx) o CSV.');
    const X = await cargarXlsx(), libro = X.read(await archivo.arrayBuffer(), { type: 'array' });
    const orden = libro.SheetNames.filter(n => ['bodega', 'existencias'].includes(normEx(n))).concat(libro.SheetNames);
    for (const n of orden) {
      // Los números se leen como números (raw) para no confundir «$85,000» con texto.
      const m = X.utils.sheet_to_json(libro.Sheets[n], { header: 1, defval: '', raw: true, blankrows: true });
      const h = m.slice(0, 20).findIndex(fila => { const c = fila.map(colEx); return c.includes('nombre') && c.includes('categoria') && c.filter(Boolean).length >= 4; });
      if (h < 0) continue;
      const titulos = m[h].map(c => String(c)), filas = [];
      const idxUtil = titulos.map((t, j) => { const k = colEx(t); return k && k !== 'hoy' ? j : -1; }).filter(j => j >= 0);
      m.slice(h + 1).forEach((fila, k) => {
        if (!idxUtil.some(j => String(fila[j] == null ? '' : fila[j]).trim() !== '')) return;   // fila vacía: se salta
        const o = { __fila: h + k + 2 };
        titulos.forEach((t, j) => { if (t.trim() !== '') o[t] = fila[j] == null ? '' : fila[j]; });
        filas.push(o);
      });
      if (!filas.length) throw new Error('No encontré filas con artículos. Escríbelos debajo de los títulos.');
      if (filas.length > 300) throw new Error(`El Excel tiene ${filas.length} filas y el máximo es 300. Súbelo en partes.`);
      return filas;
    }
    throw new Error('No encontré los títulos (Artículo, Categoría, Unidad…). Usa el Excel que baja el botón «Descargar base de datos».');
  }

  async function descargarBase(b) {
    b.disabled = true;
    try {
      const hoy = A().hoyISO(), rango = (col, n) => ({ hoja: 'Listas', rango: `$${col}$5:$${col}$${4 + Math.max(1, n)}` });
      const ACCIONES = ['Agregar', 'Cambiar', 'Eliminar'];
      const arts = articulos().slice().sort((x, y) => BODEGAS.indexOf(bodegaDe(x)) - BODEGAS.indexOf(bodegaDe(y)) || String(x.categoria).localeCompare(String(y.categoria)) || String(x.nombre).localeCompare(String(y.nombre)));
      const filas = arts.map(a => [a.id, '', bodegaDe(a), a.nombre, a.codigo || '', a.categoria, a.unidad, num(a.cantidad), '', num(a.minimo), num(a.maximo), a.ubicacion, num(a.costo), a.proveedor, EST_ART[estadoArt(a)][0], num(a.cantidad) * num(a.costo), 'Lista']);
      filas.push({ estilo: 'ejemplo', celdas: ['', 'Ejemplo (se ignora)', 'Riohacha', 'Artículo de ejemplo', 'EJE001', 'EPP', 'unidades', '', 5, 2, 10, 'Estante A1', 12000, 'Proveedor de ejemplo', '', '', ''] });
      const vacias = 20, rIni = 5, rFin = 4 + filas.length + vacias;
      const formulaLista = r => {
        const vacia = `AND(C${r}="",D${r}="",E${r}="",F${r}="",G${r}="",I${r}="",J${r}="",K${r}="",L${r}="",M${r}="",N${r}="")`;
        const ok = `AND(C${r}<>"",D${r}<>"",F${r}<>"",G${r}<>"",J${r}<>"",K${r}<>"",M${r}<>"")`;
        const faltan = `IF(C${r}="",", Bodega","")&IF(D${r}="",", Artículo","")&IF(F${r}="",", Categoría","")&IF(G${r}="",", Unidad","")&IF(J${r}="",", Mínimo","")&IF(K${r}="",", Máximo","")&IF(M${r}="",", Precio aprox.","")`;
        return `IF(LEFT(B${r},7)="Ejemplo","",IF(A${r}<>"","Lista",IF(${vacia},"",IF(${ok},"Lista","Falta: "&MID(${faltan},3,255)))))`;
      };
      const base = { nombre: 'Bodega', titulo: 'Base de datos: bodega (Riohacha, Guamal y Bogotá)', vacias, ayudaCeldas: true,
        formatos: [{ ref: `A${rIni}:Q${rFin}`, formula: `LEFT($Q${rIni},6)="Falta:"`, fondo: 'FFFFF2CC', prioridad: 10 }],
        subtitulo: `Una fila por artículo (${hoy}). Cambia lo que quieras en las filas de siempre y escribe los artículos nuevos en las filas de abajo, sin código (ID). Luego sube este mismo archivo en la app (Inventario › Bodega › Subir Excel): la app te muestra qué cambia y tú confirmas. Las columnas grises (y «¿Lista?») solo se miran. Lo que dejes vacío en un artículo que ya existe se queda como está. La fila amarilla es de ejemplo y se ignora.`,
        columnas: [
          { t: 'ID', ancho: 12, gris: true },
          { t: 'Acción', ancho: 14, lista: rango('C', ACCIONES.length), ayuda: 'Escoge de la lista (o déjala vacía para agregar/cambiar; escribe «Eliminar» solo para eliminar).' },
          { t: 'Bodega', ancho: 13, lista: rango('D', BODEGAS.length), obligatoria: true },
          { t: 'Artículo', ancho: 34, obligatoria: true, max: 80, ayuda: 'Nombre del artículo. Obligatorio en una fila nueva.' },
          { t: 'Código', ancho: 14, max: 30, ayuda: 'Opcional: código de barras (3 a 30 letras o números, sin espacios).' },
          { t: 'Categoría', ancho: 16, lista: rango('A', CATEGORIAS.length), obligatoria: true },
          { t: 'Unidad', ancho: 12, lista: rango('B', UNIDADES.length), obligatoria: true },
          { t: 'Cantidad hoy', ancho: 12, tipo: 'numero', gris: true },
          { t: 'Cantidad real (conteo)', ancho: 15, tipo: 'numero', validar: { min: 0 }, ayuda: 'Opcional: escribe lo que contaste (solo números enteros, sin puntos ni signos).' },
          { t: 'Mínimo', ancho: 10, tipo: 'numero', validar: { min: 0 }, obligatoria: true },
          { t: 'Máximo', ancho: 10, tipo: 'numero', validar: { min: 1 }, obligatoria: true, ayuda: 'Solo números enteros mayores al mínimo, sin puntos ni signos. Obligatorio en una fila nueva.' },
          { t: 'Ubicación', ancho: 32, max: 80, ayuda: 'Opcional: estante o lugar en la bodega.' },
          { t: 'Precio aprox.', ancho: 14, tipo: 'dinero', validar: { min: 0 }, obligatoria: true },
          { t: 'Proveedor', ancho: 26, max: 60, ayuda: 'Opcional: proveedor habitual del artículo.' },
          // Estado y valor se calculan con la cantidad real (si la escribieron) o, si no, con la de hoy.
          { t: 'Estado', ancho: 17, gris: true, formula: r => { const q = `IF(I${r}<>"",I${r},H${r})`; return `IF(OR(D${r}="",${q}=""),"",IF(${q}<=0,"Agotado",IF(${q}<=J${r},"Bajo del mínimo","Bien")))`; },
            resaltar: [{ texto: 'Agotado', fondo: 'FFF8D3CF', letra: 'FF9B1C14' }, { texto: 'Bajo del mínimo', fondo: 'FFFDE7BF', letra: 'FF7A4B00' }] },
          { t: 'Valor en bodega', ancho: 16, tipo: 'dinero', gris: true, formula: r => { const q = `IF(I${r}<>"",I${r},H${r})`; return `IF(OR(${q}="",M${r}=""),"",${q}*M${r})`; } },
          { t: '¿Lista?', ancho: 26, gris: true, formula: formulaLista,
            resaltar: [{ texto: 'Falta:', fondo: 'FFFFF2CC', letra: 'FF7A4B00' }, { texto: 'Lista', fondo: 'FFD8EFE1', letra: 'FF136A42' }] }
        ],
        filas };
      const instrucciones = window.ExcelBD.hojaInstrucciones({
        hoja: 'Bodega', sub: 'Cada fila es un artículo de la bodega (Riohacha, Guamal y Bogotá)', acciones: ACCIONES, conVencimiento: false,
        ayuda: [['Artículo nuevo', 'Escríbelo en las filas vacías de abajo, sin código (ID). Obligatorios: Bodega (Riohacha, Guamal o Bogotá), Artículo, Categoría, Unidad, Mínimo, Máximo y Precio. La Cantidad real es la que hay ahora (opcional).'],
          ['Cambiar la cantidad', 'Escribe lo que contaste en «Cantidad real (conteo)». La app guarda un ajuste en Movimientos. «Cantidad hoy» no se usa al subir.'],
          ['Cambiar de bodega', 'El Excel no mueve artículos entre bodegas. Para eso usa «Trasladar» en la app: sale de una bodega y entra a la otra, cada una con su movimiento. El mismo artículo puede estar en las 3 bodegas (una fila en cada una).'],
          ['Estado y Valor en bodega', 'Se calculan solos en Excel (no se suben), con la «Cantidad real (conteo)» si la escribiste y, si no, con la «Cantidad hoy». Estado: Agotado, Bajo del mínimo o Bien.'],
          ['Código', 'El código de barras o el que uses en tu bodega (3 a 30 letras o números; «BOT-040» queda BOT040). No es el ID. No se repite dentro de una bodega. Vacío en un artículo que ya existe: se queda el que tiene.'],
          ['Atajos de Excel', 'Los títulos tienen filtros (flecha), la primera fila queda fija al bajar, Ctrl+Shift+L activa o quita filtros y Ctrl+F busca un artículo.']],
        listas: [['Bodegas', BODEGAS.join(', ') + ' (siempre son estas 3)'], ['Categorías', CATEGORIAS.join(', ')], ['Unidades', UNIDADES.join(', ')]]
      });
      const noEj = `,'Bodega'!$B$${rIni}:$B$${rFin},"<>Ejemplo*"`;
      const fRes = [
        ['Total', 'Total de artículos', { formula: `COUNTIFS('Bodega'!$D$${rIni}:$D$${rFin},"<>"${noEj})`, result: arts.length }]
      ];
      Object.values(EST_ART).map(x => x[0]).forEach(est => {
        fRes.push(['Por estado', est, { formula: `COUNTIFS('Bodega'!$O$${rIni}:$O$${rFin},"${est}"${noEj})`, result: arts.filter(a => EST_ART[estadoArt(a)][0] === est).length }]);
      });
      BODEGAS.forEach(bod => {
        fRes.push(['Por bodega', bod, { formula: `COUNTIFS('Bodega'!$C$${rIni}:$C$${rFin},"${bod}"${noEj})`, result: arts.filter(a => bodegaDe(a) === bod).length }]);
      });
      fRes.push(['Revisión', 'Filas incompletas (revisar ¿Lista?)', { formula: `COUNTIF('Bodega'!$Q$${rIni}:$Q$${rFin},"Falta:*")`, result: 0 }]);
      const resumenHoja = {
        nombre: 'Resumen', titulo: 'Resumen: Bodega',
        subtitulo: `Totales automáticos con fórmulas de la hoja «Bodega» (${hoy}). Se actualizan solos al llenar o cambiar filas (la fila de ejemplo no cuenta).`,
        columnas: [{ t: 'Grupo', ancho: 22 }, { t: 'Concepto', ancho: 32 }, { t: 'Cantidad', ancho: 14, tipo: 'numero' }],
        filas: fRes
      };
      const listas = { nombre: 'Listas', titulo: 'Listas de opciones (no tocar)', subtitulo: 'Alimentan los menús desplegables de la hoja Bodega.', oculta: true, columnas: [{ t: 'Categoría', ancho: 20 }, { t: 'Unidad', ancho: 16 }, { t: 'Acción', ancho: 16 }, { t: 'Bodega', ancho: 16 }], filas: [] };
      for (let k = 0; k < Math.max(CATEGORIAS.length, UNIDADES.length, ACCIONES.length); k++) listas.filas.push([CATEGORIAS[k] || '', UNIDADES[k] || '', ACCIONES[k] || '', BODEGAS[k] || '']);
      await window.Excel.descargar({ archivo: `Base de datos Bodega ${hoy}`, hojas: [instrucciones, base, resumenHoja, listas] });
      A().toast('Listo: base de datos descargada');
    } catch (e) { A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.'); }
    finally { b.disabled = false; }
  }

  /** Las escrituras de una fila del Excel. El cambio de cantidad y su movimiento van en la misma escritura (lo piden las reglas). */
  function opsEx(x) {
    if (x.tipo === 'eliminar') return [['borrar', 'articulos', x.id]];
    if (x.tipo === 'agregar') {
      const id = window.nube.idNuevo('ar'), movId = window.nube.idNuevo('mo'), ini = x.real || 0;
      return [['set', 'articulos', id, Object.assign({ cantidad: ini }, ini > 0 ? { ultimoMov: movId } : {}, x.datos)],
        ini > 0 ? movimiento({ bodega: x.datos.bodega, costoUnit: num(x.datos.costo), articuloId: id, articulo: x.datos.nombre, tipo: 'entrada', motivo: 'inicial', cantidad: ini, saldo: ini, nota: 'Artículo nuevo (desde el Excel)' }, movId) : null].filter(Boolean);
    }
    const a = x.a;
    if (x.real === null) {
      if (!Object.keys(x.datos).length) return [];
      if (x.datos.costo == null || num(x.datos.costo) === num(a.costo)) return [['mezclar', 'articulos', a.id, x.datos]];
      verArt(a);
      const idP = window.nube.idNuevo('mo');
      return [['mezclar', 'articulos', a.id, Object.assign({ ultimoMov: idP }, x.datos)],
        movimiento({ bodega: bodegaDe(a), costoUnit: num(x.datos.costo), articuloId: a.id, articulo: x.datos.nombre || a.nombre, tipo: 'ajuste', motivo: 'precio', cantidad: 0, saldo: num(a.cantidad), nota: `Cambió el precio de ${A().cop(num(a.costo))} a ${A().cop(num(x.datos.costo))} (desde el Excel)` }, idP)];
    }
    verArt(a);
    const dif = x.real - num(a.cantidad), movId = window.nube.idNuevo('mo');
    return [['update', 'articulos', a.id, Object.assign({}, x.datos, { cantidad: window.nube.incremento(dif), ultimoMov: movId, ultimoConteo: A().hoyISO() })],
      movimiento({ bodega: bodegaDe(a), costoUnit: num(x.datos.costo != null ? x.datos.costo : a.costo), articuloId: a.id, articulo: x.datos.nombre || a.nombre, tipo: 'ajuste', motivo: 'conteo', cantidad: dif, saldo: x.real, nota: 'Ajuste desde el Excel' }, movId)];
  }
  const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  async function guardarExcelExistencias() {
    if (aplicandoEx || !previaEx) return;
    let buenas = entenderEx(previaEx.crudas).filter(x => !x.omitida && !x.errores.length);
    if (!buenas.length) return;
    const elim = buenas.filter(x => x.tipo === 'eliminar');
    if (elim.length) {
      const ok = await A().confirmar(`¿Eliminar ${pl(elim.length, 'artículo', 'artículos')}?`, `${elim.slice(0, 8).map(x => x.nombre).join(', ')}${elim.length > 8 ? '…' : ''}. Sus movimientos quedan en el historial.`, 'Eliminar');
      if (!ok) return;
      buenas = entenderEx(previaEx.crudas).filter(x => !x.omitida && !x.errores.length);   // los datos pudieron cambiar mientras se pensaba
      if (!buenas.length) { pintar(); return; }
    }
    aplicandoEx = true; errorEx = ''; pushPendientes = []; vistos = {};
    const cuenta = t => buenas.filter(x => x.tipo === t).length, ajustes = buenas.filter(x => x.real !== null && x.tipo === 'cambiar').length;
    const lotes = []; let cur = [], pesados = 0;
    const cerrar = () => { if (cur.length) lotes.push(cur); cur = []; pesados = 0; };
    buenas.forEach(x => {   // pocos artículos con movimiento por lote: así Firebase no se pasa de su límite al revisar las reglas
      const ops = opsEx(x), pesado = ops.length > 1;   // artículo con movimiento (cantidad, artículo nuevo con existencias o cambio de precio)
      if (pesados + (pesado ? 1 : 0) > 5 || cur.length + ops.length > 150) cerrar();
      cur.push(...ops); if (pesado) pesados++;
    });
    cerrar();
    const resumen = [cuenta('agregar') ? pl(cuenta('agregar'), 'agregado', 'agregados') : '', cuenta('cambiar') ? pl(cuenta('cambiar'), 'cambiado', 'cambiados') : '', cuenta('eliminar') ? pl(cuenta('eliminar'), 'eliminado', 'eliminados') : ''].filter(Boolean).join(', ');
    let hechos = 0;
    try {
      for (let k = 0; k < lotes.length; k++) {
        if (k === lotes.length - 1 && (ajustes || cuenta('eliminar'))) lotes[k].push(aviso('jefe', 'Excel de la bodega', `${persona().nombre} subió un Excel de la bodega: ${resumen}${ajustes ? `; ${pl(ajustes, 'artículo ajustado', 'artículos ajustados')} por conteo` : ''}.`));
        await guardarEscrituras(lotes[k].filter(Boolean), 5); hechos += lotes[k].length;
      }
      previaEx = null;
      A().toast(`Listo: ${resumen}.`);
      notificar(pushPendientes.slice());
    } catch (e) {
      errorEx = `${window.nube.explicar(e)}${hechos ? ' Una parte ya se guardó: revisa abajo y vuelve a subir el mismo Excel (lo que ya quedó no se repite).' : ''}`;
    } finally { aplicandoEx = false; pintar(); }
  }

  function htmlPreviaEx() {
    const App = A(), todas = entenderEx(previaEx.crudas), act = todas.filter(x => !x.omitida), buenas = act.filter(x => !x.errores.length);
    const n = t => buenas.filter(x => x.tipo === t).length, malas = act.length - buenas.length;
    const iguales = todas.filter(x => x.omitida === 'igual').length, ejemplo = todas.filter(x => x.omitida === 'ejemplo').length;
    const omit = [iguales ? `${pl(iguales, 'ya estaba igual', 'ya estaban iguales')} (no se tocan)` : '', ejemplo ? `${pl(ejemplo, 'fila de ejemplo', 'filas de ejemplo')} (se ignoran)` : ''].filter(Boolean).join(' · ');
    const partes = [n('agregar') ? `${n('agregar')} para agregar` : '', n('cambiar') ? `${n('cambiar')} para cambiar` : '', n('eliminar') ? `${n('eliminar')} para eliminar` : ''].filter(Boolean).join(' · ') || 'nada para guardar';
    let h = `<div class="card"><b>Esto entendí del Excel (${pl(todas.length, 'fila', 'filas')})</b><span class="meta">${esH(partes)}${malas ? ` · ${malas} con problema (no se guardan)` : ''}${omit ? ' · ' + esH(omit) : ''}. Revisa y toca «Guardar». Nada se guarda antes.</span></div>`;
    h += `<div class="list">${act.map(x => {
      const tono = x.errores.length ? ['Con problema', 's-peligro', 'aviso'] : x.tipo === 'agregar' ? ['Agregar', 's-disco', 'mas'] : x.tipo === 'eliminar' ? ['Eliminar', 's-peligro', 'aviso'] : ['Cambiar', 's-pend', 'lapiz'];
      return `<div class="card persona-reg${x.errores.length ? ' pausada' : ''}"><span class="card-head"><span class="card-title">${esH(x.nombre || '(sin nombre)')}</span>${App.pill(tono[0], tono[1], tono[2])}</span>
        <span class="meta">Fila ${x.fila}${x.id ? ' · ' + esH(x.id) : ' · artículo nuevo'}</span>
        ${x.errores.map(e => `<span class="meta err-txt">${esH(e)}</span>`).join('')}${x.errores.length ? '' : x.cambios.map(c => `<span class="meta">${esH(c)}</span>`).join('')}${x.errores.length ? '' : x.avisos.map(c => `<span class="meta">${esH(c)}</span>`).join('')}</div>`;
    }).join('')}</div>`;
    return h + `<div class="row acciones-inv"><button class="btn primary" type="button" data-accion="exguardar"${buenas.length && !aplicandoEx ? '' : ' disabled'}>${window.ico('check')}Guardar ${pl(buenas.length, 'cambio', 'cambios')}</button><button class="btn ghost" type="button" data-accion="exdescartar">Descartar</button></div>`;
  }

  /* ---------- base de datos en Excel de las compras (excel-bd.js): agregar muchas a la vez; lo que ya está solo se mira ---------- */
  const cfgCompras = () => ({
    clave: 'compras', hoja: 'Compras', titulo: 'Base de datos: compras', sub: 'Una fila por compra', archivo: 'Base de datos Compras',
    acciones: ['Agregar'], puedeSubir: puedoPedirCompra, puedeBajar: puedeInforme,
    columnas: [
      { t: 'Qué', k: 'que', clave: true, obligatoria: true, max: 100, ancho: 34 }, { t: 'Cantidad', k: 'cantidad', tipo: 'entero', min: 1, max: 99999, obligatoria: true },
      { t: 'Unidad', k: 'unidad', lista: UNIDADES, obligatoria: true }, { t: 'Categoría', k: 'categoria', lista: CATEGORIAS, obligatoria: true },
      { t: 'Valor total', k: 'valor', tipo: 'dinero', min: 1, obligatoria: true }, { t: 'Para qué', k: 'paraQue', obligatoria: true, max: 140, ancho: 36 },
      { t: 'Proyecto', k: 'proyecto', lista: ['Oficina', ...vigentes().map(rotulo)], defecto: 'Oficina' }, { t: 'Proveedor sugerido', k: 'provSug', max: 80, ancho: 24 },
      { t: 'Estado', k: 'estado', gris: true, ancho: 16 }, { t: 'Pidió', k: 'pide', gris: true, ancho: 22 }, { t: 'Fecha del pedido', k: 'fecha', gris: true }, { t: 'Valor pagado', k: 'pagado', tipo: 'dinero', gris: true },
      { t: 'Bodega', k: 'bodega', gris: true, ancho: 18 }],
    resumen: [
      { t: 'Por estado', col: 'estado', valores: Object.values(EST_CO).map(x => x[0]) },
      { t: 'Por categoría', col: 'categoria', valores: CATEGORIAS }
    ],
    filas: () => D().compras.filter(c => veTodo() || esMio(c)).sort((a, b) => String(b.fechaPedido || b.fechaCompra).localeCompare(String(a.fechaPedido || a.fechaCompra)))
      .map(c => ({ id: c.id, v: { que: c.que, cantidad: num(c.cantidad), unidad: c.unidad, categoria: c.categoria, valor: num(c.valorAprox), paraQue: c.paraQue, proyecto: c.proyecto || '', provSug: c.proveedorSug || '', estado: (EST_CO[c.estado] || [c.estado])[0], pide: c.pide, fecha: c.fechaPedido || c.fechaCompra || '', pagado: num(c.valorReal), bodega: bodegasCompra(c).join(' y ') } })),
    ejemplo: { que: 'Resmas de papel carta', cantidad: 5, unidad: 'resmas', categoria: 'Papelería', valor: 140000, paraQue: 'Para imprimir listas de asistencia', proyecto: 'Oficina', provSug: 'Papelería Central' },
    ayuda: [['Compra nueva', 'Cada fila nueva pide una compra de UN artículo que no va a bodega: queda «Por autorizar» y le llega el aviso a quien la autoriza (si eres el Gerente general queda autorizada). Obligatorios: Qué, Cantidad, Unidad, Categoría, Valor total y Para qué. Para varios artículos en una compra, o con fotos de cotizaciones, usa «Pedir una compra» en la app.'],
      ['Compras que ya están', 'Aquí solo se miran: no se cambian ni se eliminan desde el Excel (son el rastro de lo que se gastó).']],
    // Si se sube otra vez el mismo archivo, las filas nuevas (sin ID) no vuelven a crear la misma compra: se compara con lo que ya pidió esta persona.
    revisar: x => {
      const v = x.v, k = c => [normNom(c.que), num(c.cantidad), String(c.unidad || ''), num(c.valorAprox != null ? c.valorAprox : c.valor)].join('|'), mia = [normNom(v.que), num(v.cantidad), String(v.unidad || ''), num(v.valor)].join('|');
      if (esProyecto() && !vigentes().some(p => rotulo(p) === v.proyecto)) x.errores.push('Escoge un proyecto tuyo abierto.');
      const hace30 = Date.now() - 30 * 86400000;
      const ya = D().compras.find(c => esMio(c) && c.estado !== 'rechazado' && k(c) === mia && Date.parse(c.fechaPedido || c.fechaCompra || '') >= hace30);
      if (ya) x.errores.push(`Ya pediste esta misma compra el ${A().fechaCorta(ya.fechaPedido || ya.fechaCompra)} (mismo artículo, cantidad y valor). Si es otra, cambia algo; si es la misma, quita la fila.`);
    },
    revisarTodo: filas => {
      const vistas = new Map();
      filas.filter(x => x.tipo === 'agregar' && !x.errores.length).forEach(x => {
        const v = x.v, k = [normNom(v.que), num(v.cantidad), String(v.unidad || ''), num(v.valor)].join('|');
        if (vistas.has(k)) x.errores.push(`Es igual a la fila ${vistas.get(k)} (mismo artículo, cantidad y valor): se pediría la misma compra dos veces.`); else vistas.set(k, x.fila);
      });
    },
    maxOps: 8, // Hasta cuatro compras con sus correos y las lecturas de proyecto.
    opsAgregar: x => {
      const v = x.v, g = esGerenteGeneral() && !vigentes().some(p => rotulo(p) === v.proyecto && p.coordinadorCorreo);
      const doc = Object.assign({ que: v.que, cantidad: v.cantidad, unidad: v.unidad, categoria: v.categoria, valorAprox: v.valor, paraQue: v.paraQue + (v.proyecto ? ` (${v.proyecto})` : ''), proyecto: v.proyecto, proyectoId: vigentes().find(p => rotulo(p) === v.proyecto)?.codigo || '', proveedorSug: v.provSug,
        lineas: [{ que: v.que, cantidad: v.cantidad, unidad: v.unidad, valor: v.valor, articuloId: '', bodega: '' }], cotizaciones: [], pide: persona().nombre, pideRol: persona().rol, autoriza: g ? persona().nombre : '', autorizaJefe: '', estado: g ? 'autorizado' : 'pedido',
        proveedor: '', valorReal: 0, fechaPedido: A().hoyISO(), fechaCompra: '', entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false }, misMarcas());
      doc.historial = [{ fecha: ahora(), texto: 'Pidió la compra (desde el Excel)', por: persona().nombre }];
      if (g) { doc.autorizaCorreo = window.nube.correo(); doc.historial.push({ fecha: ahora(), texto: 'Autorizó la compra (Gerente general: lo que pide no necesita autorización)', por: persona().nombre }); }
      const id = window.nube.idNuevo('co');
      if (!g && esGerenteGeneral()) doc.pideGeneral = true;
      return [['set', 'compras', id, doc], g || porCotizar(doc)
        ? correoCompra({ ...doc, id }, g ? 'compra-autorizada' : 'compra-para-cotizar')
        : correoCola({ tipo: 'compra-por-autorizar', paraCorreo: autorizadorDe(doc) === 'gerente' ? 'rol:gerente-general' : 'rol:coordcompras',
          asunto: 'Compra por autorizar · ' + doc.que, resumen: doc.que, filas: filasCompraCorreo(doc.lineas),
          total: doc.valorAprox, proyecto: doc.proyecto || '', enlace: '#/inventario/compras/' + id })];
    },
    alGuardar: buenas => {
      pushPendientes = [];
      const cotizar = buenas.filter(x => vigentes().some(p => rotulo(p) === x.v.proyecto && p.coordinadorCorreo)).length;
      const avisos = cotizar ? [aviso('compras', 'Compras por cotizar', persona().nombre + ' pidió cotizar ' + cotizar + ' desde Excel.', true)] : [];
      buenas = buenas.slice(cotizar);
      if (!buenas.length) return avisos;
      return [...avisos, esGerenteGeneral() ? aviso('compras', 'Compras autorizadas: hay que comprar', `${persona().nombre} autorizó ${buenas.length} ${buenas.length === 1 ? 'compra' : 'compras'} desde un Excel.`)
        : aviso(ROL_DE[autorizadorDe({ pideRol: persona().rol, estado: 'pedido' })], 'Compras por autorizar', `${persona().nombre} pidió ${buenas.length} ${buenas.length === 1 ? 'compra' : 'compras'} desde un Excel.`)];
    },
    despues: () => notificar(pushPendientes.slice())
  });
  window.ExcelBD.conectar($('invContenido'), { compras: cfgCompras }, () => pintar());

  /* ---------- eventos ---------- */
  $('invSecciones').addEventListener('click', e => {
    const b = e.target.closest('[data-sec]'); if (!b) return;
    irSeccion(b.dataset.sec);
  });
  $('qInventario').addEventListener('input', UI.retardar(() => pintar(), 300));
  $('btnPedirMaterial').addEventListener('click', () => pedirMaterial());
  $('btnPedirCompra').addEventListener('click', () => pedirCompra());
  /* ---------- escanear el código de un artículo ---------- */
  /** Abre el lector. `conocidos`: los códigos que ya existen (así lee más rápido); en «artículo nuevo» no se pasan, porque ese código no existe todavía. */
  async function leerCodigoArt(titulo, conocidos) {
    try { await UI.cargarScript('codigos.js?v=2'); }
    catch (e) { A().toast('No se pudo abrir el lector de códigos. Revisa la conexión o escribe el código.'); return null; }
    return window.Codigos.leer({ titulo, conocidos: conocidos || articulos().map(a => a.codigo).filter(Boolean) });
  }
  const codigosDe = lista => lista.map(a => a.codigo).filter(Boolean);
  /** Escanea y abre el artículo con ese código (respeta la bodega que tienes filtrada). Si no existe y eres de Bodega, ofrece agregarlo con ese código. */
  async function escanearArt() {
    const s = await leerCodigoArt('Escanear el código del artículo');
    if (!s) return true;
    const c = normCod(s), todos = articulos().filter(a => a.codigo && normCod(a.codigo) === c);
    const aqui = sub.bodega === 'todas' ? todos : todos.filter(a => bodegaDe(a) === sub.bodega);
    if (aqui.length === 1) { verArticulo(aqui[0]); return true; }
    if (!aqui.length && todos.length === 1) { A().toast(`Ese código es de la bodega de ${bodegaDe(todos[0])} (tenías filtrada otra).`); verArticulo(todos[0]); return true; }
    if (!todos.length && esBodega()) {
      if (normCod(s).length > 30) { A().toast(`El código leído tiene ${normCod(s).length} caracteres y el máximo es 30: escríbelo a mano o usa uno más corto.`); return true; }
      const ok = await A().confirmar(`No hay un artículo con el código ${s}`, 'Puedes agregarlo ahora: el código ya queda escrito.', 'Agregar artículo con este código');
      if (ok) { editarArticulo(null, normCod(s)); return true; }
      // Si no se agrega, se hace lo de siempre: se dice y el código queda escrito en el buscador.
    }
    $('qInventario').value = s; sub.bodega = 'todas'; sub.categoria = 'todas'; A().S.filtro.inventario = ''; pintar();
    A().toast(todos.length ? `Hay ${todos.length} artículos con el código ${s}: escoge el de tu bodega.` : `No hay un artículo con el código ${s}`);
    return true;
  }
  /** En el formulario del artículo: escanea y escribe el código en su campo (sin recortarlo: si es muy largo, se avisa). */
  async function escanearParaCampo() {
    const s = await leerCodigoArt('Escanear el código del artículo', []);
    if (!s || !accion || $('shAccion').hidden || !$('acCodigo')) return true;
    const c = normCod(s);
    if (c.length > 30) { A().toast(`El código leído tiene ${c.length} caracteres y el máximo es 30. No se escribió: usa uno más corto o escríbelo a mano.`); return true; }
    $('acCodigo').value = c;
    return true;
  }
  /** Dentro de un formulario (conteo, entrada, salida, pedir material): el código leído escoge el artículo o salta a su campo. */
  async function escanearEnForm(modo) {
    const s = await leerCodigoArt('Escanear el código del artículo', codigosDe(modo === 'conteo' && conteoEst ? conteoEst.ids.map(artPorId).filter(Boolean) : articulos()));
    if (!s || !accion || $('shAccion').hidden) return true;
    const c = normCod(s), con = articulos().filter(a => a.codigo && normCod(a.codigo) === c);
    if (!con.length) { A().toast(`No hay un artículo con el código ${s}`); return true; }
    if (modo === 'conteo') {
      const a = con.find(x => conteoEst && conteoEst.ids.includes(x.id)), inp = a && $('cn-' + a.id);
      if (!inp) { A().toast(`${con[0].nombre} no está en este conteo (bodega de ${bodegaDe(con[0])}).`); return true; }
      try { inp.scrollIntoView({ block: 'center' }); } catch (e) {}
      inp.focus(); A().toast(`${a.nombre}: escribe lo que contaste.`);
      return true;
    }
    const sel = $('acArt'); if (!sel) return true;
    // Con la bodega que tiene escogida; si el artículo está en otra, se dice (no se cambia la bodega sin avisar).
    const op = con.find(x => [...sel.options].some(o => o.value === x.id));
    if (!op) { A().toast(`El ${con[0].nombre} está en la bodega de ${bodegaDe(con[0])}: cambia la bodega de arriba.`); return true; }
    sel.value = op.id; sel.dispatchEvent(new Event('change', { bubbles: true }));
    A().toast(`Escogido: ${op.nombre}`);
    return true;
  }
  const botonEscanear = modo => `<div class="acc-rap">${boton('escanearform', 'Escanear código del artículo', 'codigo', ` data-modo="${modo}" data-id=""`)}</div>`;
  function alTocar(e) {
    const rp = e.target.closest('[data-res-per]');
    if (rp) { sub.perRes = rp.dataset.resPer === 'mesAnt' ? 'mesAnt' : 'mes'; pintar(); return; }
    const fl = e.target.closest('[data-res-filtrar]');
    if (fl) {
      abrirConsultarCon({ per: sub.perRes, dia: sub.diaRes, desde: sub.desdeRes, hasta: sub.hastaRes, valores: { bodega: sub.bodRes === 'todas' ? '' : sub.bodRes } });
      return;
    }
    const ci = e.target.closest('[data-cuadre-ir="inventario"]');
    if (ci) {
      abrirConsultarCon({ per: sub.perRes, dia: sub.diaRes, desde: sub.desdeRes, hasta: sub.hastaRes, valores: { bodega: sub.bodRes === 'todas' ? '' : sub.bodRes } });
      return;
    }
    const dt = e.target.closest('[data-det]');
    if (dt && detReg && detReg.abrir(dt.dataset.det)) return;
    const sb = e.target.closest('[data-sub]');
    if (sb) { sub[sb.dataset.sub] = sb.dataset.val; pintar(); return; }
    const b = e.target.closest('[data-accion]'); if (!b) return;
    const d = D(), id = b.dataset.id;
    const c = d.compras.find(x => x.id === id) || null, s = d.solicitudes.find(x => x.id === id) || null, a = artPorId(id), pv = provs().find(x => x.id === id) || null;
    const proy = porCodigo(id);
    const mapa = {
      kitnuevo: () => gestionaKits() && editarKit(null), kiteditar: () => gestionaKits() && editarKit(D().kits.find(k => k.id === id)),
      comprarfalta: () => s && comprarFaltantes(s),
      nuevoproy: () => editarProyecto(null), verproy: () => proy && verProyecto(proy),
      editarproy: () => proy && editarProyecto(proy), cerrarproy: () => proy && cerrarProyecto(proy),
      cotizar: () => c && cotizar(c),
      pedir: () => a && pedirCompra(a.id, Number(b.dataset.cant) || 0, null, b.dataset.sol || ''), pedirbajo: () => pedirBajo(), autorizar: () => c && autorizar(c), rechazar: () => c && rechazar(c),
      comprar: () => c && registrarCompra(c), imprimirorden: () => c && imprimirOrden(c), recibir: () => c && puedoRecibir(c) && recibir(c), revisada: () => c && marcarRevisada(c), vercompra: () => c && verCompra(c),
      entregar: () => s && entregar(s, b.dataset.desde || ''), versol: () => s && (verSolicitud(s), true), traer: () => a && esBodega() && (trasladar(a, b.dataset.dest, Number(b.dataset.cant) || 0), true), noentregar: () => s && noEntregar(s), sinaut: () => registrarCompra(null, true),
      entrada: () => entradaSalida('entrada', a ? a.id : ''), entdev: () => entradaSalida('entrada', a ? a.id : '', true), entcompra: () => (entradaCompras(), true), salida: () => entradaSalida('salida', a ? a.id : ''),
      nuevoart: () => editarArticulo(null), editart: () => a && editarArticulo(a), copiaart: () => a && esBodega() && copiarArticulo(a), eliminarart: () => null, recalcdisp: () => null, verart: () => a && verArticulo(a), pedirmat: () => a && pedirMaterial(a.id),
      historden: () => a && (histOrden = b.dataset.val === 'viejo' ? 'viejo' : 'nuevo', repintarHist(a)), histotras: () => a && (histOtras = !histOtras, repintarHist(a)),
      trasladar: () => a && trasladar(a), conteo: () => conteo(), volverconteo: () => (conteoEst ? conteoContar(conteoEst.bod, conteoEst.cat, conteoEst.solo) : conteo()), contarhoy: () => { const ids = contarHoyDe(b.dataset.bod); if (!ids.length) { A().toast('Ya no queda nada por contar hoy en esa bodega.'); return true; } return conteoContar(b.dataset.bod, '', ids); }, borrarborrador: () => { borrarBorrador(b.dataset.bod); conteo(b.dataset.bod); }, excel: () => descargarExcel(b), bdexcel: () => (esBodega() || puedeInforme() ? descargarBase(b) : null), informe: () => (puedeInforme() ? (abrirInforme(), true) : null), exguardar: () => guardarExcelExistencias(), exdescartar: () => { previaEx = null; errorEx = ''; pintar(); }, monto: () => cambiarMonto(), kardex: () => a && kardex(a), excelkardex: () => a && descargarKardex(b, a),
      escanear: () => escanearArt(), escancodigo: () => escanearParaCampo(), escanearform: () => escanearEnForm(b.dataset.modo || ''),
      verprov: () => pv && verProv(pv), nuevoprov: () => gestionaProv() && (formProv(null), true), editprov: () => pv && gestionaProv() && (formProv(pv), true), borrarprov: () => null,
      quitarq: () => { $('qInventario').value = ''; pintar(); return true; },
      vista: () => { guardarVista(id); pintar(); return true; },
      ordenar: () => { ordenT = ordenT.col === id ? { col: id, dir: -ordenT.dir } : { col: id, dir: 1 }; pintar(); return true; },
      masLinea: () => masLinea(), quitarLinea: () => quitarLinea(b.dataset.n), quitarCompraInicial: () => quitarCompraInicial(),
      ir: () => { seccion = b.dataset.sec; if (BOD_DE_SEC[seccion]) sub[BOD_DE_SEC[seccion]] = 'todas'; sub.categoria = 'todas'; if (b.dataset.subk) sub[b.dataset.subk] = b.dataset.subv; A().S.filtro.inventario = b.dataset.filtro || ''; $('qInventario').value = ''; A().pintarTodo(); }
    };
    const fn = mapa[b.dataset.accion];
    // Si el registro ya no existe (otra persona lo cambió o borró), se avisa en vez de no hacer nada.
    if (!fn || fn() === null) A().toast('Ese registro ya cambió. Revisa la lista otra vez.');
  }
  $('invContenido').addEventListener('click', alTocar);
  // Las tarjetas que hacen de botón (role="button") también se activan con Enter o Espacio.
  $('invContenido').addEventListener('keydown', e => { const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('[role="button"][data-accion]')) { e.preventDefault(); t.click(); } });
  $('invContenido').addEventListener('change', async e => {
    const sb = e.target.closest('select[data-sub-sel]');
    if (sb) {
      const clave = sb.dataset.subSel;
      sub[clave] = sb.value;
      pintar();
      const n = $('invContenido').querySelector(`select[data-sub-sel="${CSS.escape(clave)}"]`); if (n) n.focus();
      return;
    }
    const ps = e.target.closest('select[data-res-persel]');
    if (ps) {
      // El período del Resumen es una lista desplegable: escoger una opción hace lo mismo que el botón de antes.
      sub.perRes = ps.value; pintar();
      const n = $('invContenido').querySelector('select[data-res-persel]'); if (n) n.focus();
      return;
    }
    const rf = e.target.closest('[data-res-fecha]');
    if (rf) {
      const c = rf.dataset.resFecha;
      if (c === 'dia') sub.diaRes = rf.value;
      else if (c === 'desde') sub.desdeRes = rf.value;
      else if (c === 'hasta') sub.hastaRes = rf.value;
      pintar();
      return;
    }
    const arch = e.target.closest('#invArchivo'); if (!arch || !esBodega()) return;
    errorEx = '';
    const archivo = arch.files && arch.files[0]; arch.value = '';   // se limpia para poder subir el mismo archivo otra vez
    try { const filas = await leerExcelExistencias(archivo); previaEx = filas ? { crudas: filas } : null; }
    catch (er) { previaEx = null; errorEx = er && er.message === 'xlsx' ? 'No se pudo cargar el lector de Excel. Revisa la conexión y vuelve a intentar.' : (er && er.message) || 'No se pudo leer el archivo.'; }
    pintar();
  });
  $('acCampos').addEventListener('click', alTocar);
  tecladoLineas($('acCampos'));
  $('acForm').addEventListener('submit', e => { e.preventDefault(); guardar(); });
  $('acSecundario').addEventListener('click', () => { if (accion && accion.alSecundario) accion.alSecundario(); });

  // Los selectores de las líneas extra de una compra llenan solos el nombre y el valor, como el primero.
  $('acCampos').addEventListener('change', e => {
    const ho = e.target.closest('select[data-historden-sel]');
    if (ho) {
      const a = artPorId(ho.dataset.id);
      if (a) { histOrden = ho.value === 'viejo' ? 'viejo' : 'nuevo'; repintarHist(a); const n = $('acCampos').querySelector('select[data-historden-sel]'); if (n) n.focus(); }
      return;
    }
    const sw = e.target.closest('input[data-histotras-sw]');
    if (sw) {
      const a = artPorId(sw.dataset.id);
      if (a) { histOtras = !!sw.checked; repintarHist(a); const n = $('acCampos').querySelector('input[data-histotras-sw]'); if (n) n.focus(); }
      return;
    }
    const va = e.target.closest('select[data-lx="va"]');
    if (va) { const f0 = va.closest('.linea-extra'); f0.querySelector('[id^="lxBox"]').hidden = va.value !== 'si'; if (va.value !== 'si') { f0.querySelector('[id^="lxBodBox"]').hidden = true; return; } }
    const sel = va ? va.closest('.linea-extra').querySelector('select[data-lx="art"]') : e.target.closest('select[data-lx="art"]'); if (!sel) return;
    const f = sel.closest('.linea-extra'); if (!f) return;
    // «Artículo nuevo»: pregunta la bodega y no llena nada.
    const bb = f.querySelector('[id^="lxBodBox"]'); if (bb) bb.hidden = sel.value !== NUEVO_ART;
    const x = artPorId(sel.value); if (!x) return;
    const n = Math.max(1, num(x.maximo) - num(x.cantidad));
    $('lxUni' + f.dataset.n).value = x.unidad;
    f.querySelector('[data-lx="que"]').value = x.nombre; f.querySelector('[data-lx="cant"]').value = n; f.querySelector('[data-lx="val"]').value = num(x.costo) * n; accion.guardarBorrador?.();
  });

  /* ---------- informe para la reunión (informes.js) ---------- */
  const INC_INV = [
    ['bodega', 'Bodega (existencias y movimientos)', 'Bodega'],
    ['compras', 'Compras', 'Compras'],
    ['pedidos', 'Pedidos de material', 'Pedidos']
  ];
  function construirInforme({ periodo: per, sede, incluir }) {
    const App = A(), Inf = window.Informes, cop = App.cop, d = D();
    const validasInc = INC_INV.map(x => x[0]);
    const inc = Array.isArray(incluir) && incluir.length ? validasInc.filter(k => incluir.includes(k)) : validasInc.slice();
    const incBod = inc.includes('bodega');
    const incCom = inc.includes('compras');
    const incPed = inc.includes('pedidos');

    const bod = BODEGAS.includes(sede) ? sede : 'Todas';
    const bodParam = bod === 'Todas' ? 'todas' : bod;
    const enBod = b => bod === 'Todas' || b === bod;
    const fCol = f => Inf.fechaCol(f);
    const enR = (f, r) => { const x = fCol(f); return !!x && x >= r.desde && x <= r.hasta; };
    const ant = per.anterior;
    const hoyC = Inf.hoyCol();
    const valC = c => valorCompraEn(c, bodParam);

    const arts = articulos().filter(a => enBod(bodegaDe(a))).slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
    const agotados = arts.filter(a => estadoArt(a) === 'agotado');
    const bajos = arts.filter(a => estadoArt(a) === 'bajo');
    const bien = arts.filter(a => estadoArt(a) === 'bien');
    const valorTotal = arts.reduce((s, a) => s + num(a.cantidad) * num(a.costo), 0);
    const valorPorBod = BODEGAS.map(b => ({ b, val: articulos().filter(a => bodegaDe(a) === b).reduce((s, a) => s + num(a.cantidad) * num(a.costo), 0) }));

    // Entradas, salidas, traslados y conteos (sin traslados en salidas/entradas, igual que la pantalla Resumen)
    const movsTodos = (d.movimientos || []).filter(m => enBod(bodegaMov(m)));
    const movsPer = movsTodos.filter(m => enR(m.fecha, per)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const movsAnt = movsTodos.filter(m => enR(m.fecha, ant));
    const entPer = movsPer.filter(m => m.tipo === 'entrada' && m.motivo !== 'traslado');
    const entAnt = movsAnt.filter(m => m.tipo === 'entrada' && m.motivo !== 'traslado');
    const salPer = movsPer.filter(m => m.tipo === 'salida' && m.motivo !== 'traslado');
    const salAnt = movsAnt.filter(m => m.tipo === 'salida' && m.motivo !== 'traslado');
    const entCant = entPer.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    const entVal = entPer.reduce((s, m) => s + costoDe(m), 0);
    const entValAnt = entAnt.reduce((s, m) => s + costoDe(m), 0);
    const salCant = salPer.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    const salVal = salPer.reduce((s, m) => s + costoDe(m), 0);
    const salValAnt = salAnt.reduce((s, m) => s + costoDe(m), 0);
    const salPorProy = agrupar(salPer, m => nombreProyecto(m) || 'Sin proyecto', costoDe);

    const contarTraslados = lista => {
      const vistos = new Set(); let n = 0;
      lista.filter(m => m.motivo === 'traslado').forEach(m => {
        if (m.trasladoId) { if (!vistos.has(m.trasladoId)) { vistos.add(m.trasladoId); n++; } }
        else if (m.tipo === 'salida' || bod !== 'Todas') n++;
      });
      return n;
    };
    const trasPer = contarTraslados(movsPer), trasAnt = contarTraslados(movsAnt);
    const contPer = movsPer.filter(m => m.motivo === 'conteo');
    const contAnt = movsAnt.filter(m => m.motivo === 'conteo');
    const difContUnid = contPer.reduce((s, m) => s + num(m.cantidad), 0);
    const difContAbs = contPer.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    const difContVal = contPer.reduce((s, m) => s + costoDe(m), 0);

    // Pedidos de material
    const solsTodas = (d.solicitudes || []).filter(s => bod === 'Todas' || bodegasSol(s).includes(bod));
    const solsLlegPer = solsTodas.filter(s => enR(s.fecha, per)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const solsLlegAnt = solsTodas.filter(s => enR(s.fecha, ant));
    const solsEntPer = solsTodas.filter(s => s.estado === 'entregada' && enR(s.fechaEntrega || s.fecha, per));
    const solsRechPer = solsTodas.filter(s => s.estado === 'rechazada' && enR(s.fechaEntrega || s.fecha, per));
    const solsPend = solsTodas.filter(pedidoAbierto).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const solsPendViejos = solsPend.filter(s => { const f = fCol(s.fecha); return f && Inf.diasEn(f, hoyC) - 1 > 2; });
    const tiemposSol = solsTodas.filter(s => s.estado !== 'pendiente' && enR(s.fechaEntrega || s.fecha, per)).map(s => {
      const a = Date.parse(s.fecha), b = Date.parse(s.fechaEntrega);
      return Number.isFinite(a) && Number.isFinite(b) && b >= a ? (b - a) / 86400000 : null;
    }).filter(x => x != null);
    const promRespDias = tiemposSol.length ? Math.round((tiemposSol.reduce((s, x) => s + x, 0) / tiemposSol.length) * 10) / 10 : null;

    // Top 5 artículos más pedidos en el período (por solicitudes llegadas; si no hay y se incluye bodega, por salidas de entrega)
    const mapaPed = new Map();
    const sumarPed = (artId, nombre, cant, reg) => {
      const k = artId || nombre;
      const e = mapaPed.get(k) || { artId, nombre, unidades: 0, pedidos: 0, items: [] };
      e.unidades += Math.abs(num(cant)); e.pedidos++;
      if (reg) e.items.push(reg);
      mapaPed.set(k, e);
    };
    solsLlegPer.forEach(s => lineasSolicitud(s).forEach(l => sumarPed(l.articuloId, l.articulo, cantLinea(l), s)));
    if (!mapaPed.size && incBod) salPer.filter(m => m.motivo === 'entrega').forEach(m => sumarPed(m.articuloId, m.articulo, m.cantidad, m));
    const topPedidos = Array.from(mapaPed.values()).sort((a, b) => b.unidades - a.unidades || b.pedidos - a.pedidos || String(a.nombre).localeCompare(String(b.nombre), 'es')).slice(0, 5);

    // Compras (misma regla que htmlResumen: estados comprado/recibido/sin-autorizar, fechaCompra y bodegasRealesCompra para lo ejecutado)
    const compsTodas = (d.compras || []).filter(c => bod === 'Todas' || bodegasCompra(c).includes(bod));
    const compsReales = (d.compras || []).filter(c => bod === 'Todas' || bodegasRealesCompra(c).includes(bod));
    const fechaReciboCompra = c => {
      const h = (Array.isArray(c.historial) ? c.historial : []).slice().reverse().find(x => x && /Recibido en bodega|Entregado a/i.test(x.texto || ''));
      return (h && h.fecha) || c.fechaCompra || c.fechaPedido;
    };
    const compPedPer = compsTodas.filter(c => c.estado !== 'sin-autorizar' && enR(c.fechaPedido || c.fechaCompra, per));
    const compAutPer = compsTodas.filter(c => ['autorizado', 'comprado', 'recibido'].includes(c.estado) && enR(c.fechaPedido || c.fechaCompra, per));
    const compRecPer = compsTodas.filter(c => c.estado === 'recibido' && enR(fechaReciboCompra(c), per));
    const compHechasPer = compsReales.filter(c => HECHAS.includes(c.estado) && enR(c.fechaCompra, per));
    const compHechasAnt = compsReales.filter(c => HECHAS.includes(c.estado) && enR(c.fechaCompra, ant));
    const compSinAutPer = compsReales.filter(c => c.estado === 'sin-autorizar' && enR(c.fechaCompra || c.fechaPedido, per));
    const compSinAutAnt = compsReales.filter(c => c.estado === 'sin-autorizar' && enR(c.fechaCompra || c.fechaPedido, ant));
    const compSinAutPend = compsTodas.filter(c => c.estado === 'sin-autorizar' && !c.revisada);
    const compSobrecosto = compsReales.filter(c => sobrecosto(c) && enR(c.fechaCompra, per));
    const compPorAut = compsTodas.filter(c => esPorAutorizar(c));
    const compFaltaComprar = compsTodas.filter(c => c.estado === 'autorizado');
    const compFaltaRecibir = compsTodas.filter(c => c.estado === 'comprado');
    const totalCompPer = compHechasPer.reduce((s, c) => s + valC(c), 0);
    const totalCompAnt = compHechasAnt.reduce((s, c) => s + valC(c), 0);
    const sinAutValPer = compSinAutPer.reduce((s, c) => s + valC(c), 0);
    const compPorCat = agrupar(compHechasPer, c => c.categoria || 'Otro', valC);

    // Artículos clase A sin conteo reciente
    const sinConteoA = porContarHoy().filter(x => x.clase === 'A' && enBod(bodegaDe(x.a)));

    // 1. Lo más importante de la semana / período (3 a 5 frases concretas, adaptadas a lo incluido)
    const resumen = [];
    if (incBod) {
      resumen.push(`Hoy el inventario ${bod === 'Todas' ? 'en las 3 bodegas' : 'en ' + bod} suma ${cop(valorTotal)} en ${pl(arts.length, 'artículo', 'artículos')}: ${pl(agotados.length, 'agotado', 'agotados')} y ${pl(bajos.length, 'bajo del mínimo', 'bajos del mínimo')}${agotados.length ? ` (sin existencias: ${agotados.slice(0, 2).map(a => a.nombre).join(', ')})` : ''}.`);
      const difSal = salVal - salValAnt;
      const cmpSal = salValAnt === 0 && salVal > 0 ? 'sin salidas en el período anterior'
        : difSal === 0 ? 'igual que el período anterior' : `${cop(Math.abs(difSal))} ${difSal > 0 ? 'más' : 'menos'} que el período anterior`;
      resumen.push(`En el período salieron ${salCant} unidades (${cop(salVal)}, ${cmpSal}) y entraron ${entCant} unidades (${cop(entVal)}); los traslados entre bodegas no se cuentan como consumo.`);
      if (trasPer || contPer.length) {
        resumen.push(`Se hicieron ${pl(trasPer, 'traslado entre bodegas', 'traslados entre bodegas')} y ${pl(contPer.length, 'ajuste por conteo', 'ajustes por conteo')}${contPer.length ? ` (diferencia neta: ${difContUnid > 0 ? '+' : ''}${difContUnid} unidades)` : ''}.`);
      } else if (!incCom && !incPed) {
        resumen.push('No hubo traslados entre bodegas ni ajustes por conteo en este período.');
      }
    }
    if (incPed) {
      const difPed = solsLlegPer.length - solsLlegAnt.length;
      const cmpPed = solsLlegAnt.length === 0 && solsLlegPer.length > 0 ? 'sin pedidos en el período anterior'
        : difPed === 0 ? 'igual que el período anterior' : `${Math.abs(difPed)} ${difPed > 0 ? 'más' : 'menos'} que el período anterior`;
      resumen.push(`Llegaron ${pl(solsLlegPer.length, 'pedido de material', 'pedidos de material')} (${cmpPed}): ${solsEntPer.length} entregados, ${solsRechPer.length} rechazados y ${solsPend.length} en espera hoy${solsPendViejos.length ? ` (${solsPendViejos.length} llevan más de 2 días)` : ''}.`);
      if (!incBod && !incCom) {
        resumen.push(topPedidos.length ? `El artículo más pedido fue ${topPedidos[0].nombre} con ${topPedidos[0].unidades} unidades.` : 'No hubo pedidos de material registrados en este período.');
        resumen.push(promRespDias != null ? `El tiempo promedio de respuesta a los pedidos fue de ${promRespDias.toLocaleString('es-CO')} días.` : 'Aún no hay pedidos respondidos en este período para calcular tiempo promedio.');
      }
    }
    if (incCom) {
      const difComp = totalCompPer - totalCompAnt;
      const cmpComp = totalCompAnt === 0 && totalCompPer > 0 ? 'sin compras ejecutadas en el período anterior'
        : difComp === 0 ? 'igual que el período anterior' : `${cop(Math.abs(difComp))} ${difComp > 0 ? 'más' : 'menos'} que el período anterior`;
      resumen.push(`Se compraron ${cop(totalCompPer)} en ${pl(compHechasPer.length, 'compra', 'compras')} (${cmpComp}); ${compPedPer.length} pedidas, ${compAutPer.length} autorizadas y ${compRecPer.length} recibidas.`);
      if (!incBod && !incPed) {
        resumen.push(compPorCat.length ? `La categoría con mayor gasto fue ${compPorCat[0][0]} (${cop(compPorCat[0][1])}).` : 'No hubo compras ejecutadas por categoría en este período.');
        resumen.push(`Hoy hay ${pl(compPorAut.length, 'compra por autorizar', 'compras por autorizar')}, ${compFaltaComprar.length} por comprar, ${compFaltaRecibir.length} por recibir y ${pl(compSinAutPend.length, 'compra sin autorización sin revisar', 'compras sin autorización sin revisar')}.`);
      } else if (compSinAutPend.length || compPorAut.length) {
        resumen.push(`En compras falta atender ${pl(compPorAut.length, 'pendiente de autorización', 'pendientes de autorización')} y ${pl(compSinAutPend.length, 'compra sin autorizar sin revisar', 'compras sin autorizar sin revisar')}.`);
      }
    }

    // 2. Cifras clave (cada una con tipo 'periodo' o 'hoy' y su explicación en español sencillo)
    const cifras = [];
    if (incBod) {
      cifras.push(
        { k: 'agotados', t: 'Artículos agotados y bajos (hoy)', tipo: 'hoy', valor: agotados.length + bajos.length, antes: null, formato: 'entero', subirEsMalo: true,
          semaforo: agotados.length > 0 ? 'rojo' : bajos.length > 0 ? 'naranja' : 'verde',
          detalle: `${pl(agotados.length, 'agotado', 'agotados')} · ${pl(bajos.length, 'bajo del mínimo', 'bajos del mínimo')}`,
          explicacion: 'Artículos sin existencias o por debajo de su mínimo hoy; necesitan traslado o reposición.' },
        { k: 'valor', t: 'Valor en bodega (hoy)', tipo: 'hoy', valor: valorTotal, antes: null, formato: 'dinero', subirEsMalo: false,
          semaforo: 'verde',
          detalle: bod === 'Todas' ? valorPorBod.map(x => `${x.b}: ${cop(x.val)}`).join(' · ') : `${pl(arts.length, 'artículo', 'artículos')} en ${bod}`,
          explicacion: 'Suma de cantidad por costo unitario de lo que hay hoy en las estanterías.' },
        { k: 'entradas', t: 'Entradas a bodega', tipo: 'periodo', valor: entVal, antes: entValAnt, formato: 'dinero', subirEsMalo: false,
          semaforo: entPer.length > 0 ? 'verde' : 'naranja',
          detalle: `${pl(entPer.length, 'movimiento', 'movimientos')} · ${entCant} unidades`,
          explicacion: 'Valor de artículos que ingresaron a bodega en el período (sin contar traslados entre bodegas).' },
        { k: 'salidas', t: 'Salidas de bodega', tipo: 'periodo', valor: salVal, antes: salValAnt, formato: 'dinero', subirEsMalo: false,
          semaforo: 'verde',
          detalle: `${pl(salPer.length, 'movimiento', 'movimientos')} · ${salCant} unidades`,
          explicacion: 'Consumo real de bodega en el período (entregas y daños, excluyendo traslados).' }
      );
    }
    if (incPed) {
      cifras.push(
        { k: 'pedidos', t: 'Pedidos de material', tipo: 'periodo', valor: solsLlegPer.length, antes: solsLlegAnt.length, formato: 'entero', subirEsMalo: false,
          semaforo: solsPendViejos.length > 0 ? 'rojo' : solsPend.length > 0 ? 'naranja' : 'verde',
          detalle: `${solsEntPer.length} entregados · ${solsRechPer.length} rechazados · ${solsPend.length} en espera hoy${promRespDias != null ? ` · prom. ${promRespDias.toLocaleString('es-CO')} d` : ''}`,
          explicacion: 'Solicitudes de material pedidas a bodega por los equipos de trabajo en el período.' }
      );
    }
    if (incCom) {
      cifras.push(
        { k: 'compras', t: 'Compras del período', tipo: 'periodo', valor: totalCompPer, antes: totalCompAnt, formato: 'dinero', subirEsMalo: true,
          semaforo: compSinAutPend.length > 0 || compSobrecosto.length > 0 ? 'rojo' : compPorAut.length > 0 ? 'naranja' : 'verde',
          detalle: `${pl(compHechasPer.length, 'ejecutada', 'ejecutadas')} · ${compPedPer.length} pedidas · ${compAutPer.length} autorizadas · ${compRecPer.length} recibidas`,
          explicacion: 'Valor pagado (o aproximado) de las compras compradas, recibidas o sin autorizar en el período.' },
        { k: 'sinAut', t: 'Compras sin autorizar', tipo: 'periodo', valor: compSinAutPer.length, antes: compSinAutAnt.length, formato: 'entero', subirEsMalo: true,
          semaforo: compSinAutPend.length > 0 || compSinAutPer.length > 0 ? 'rojo' : 'verde',
          detalle: `${cop(sinAutValPer)} en período · ${compSinAutPend.length} sin revisar hoy`,
          explicacion: 'Compras realizadas sin aprobación previa durante el período; requieren revisión.' }
      );
    }
    if (incBod) {
      cifras.push(
        { k: 'conteos', t: 'Traslados y conteos', tipo: 'periodo', valor: trasPer + contPer.length, antes: trasAnt + contAnt.length, formato: 'entero', subirEsMalo: false,
          semaforo: difContAbs > 0 ? 'naranja' : 'verde',
          detalle: `${pl(trasPer, 'traslado', 'traslados')} · ${pl(contPer.length, 'conteo', 'conteos')}${contPer.length ? ` (dif. ${difContUnid > 0 ? '+' : ''}${difContUnid}, ${cop(difContVal)})` : ''}`,
          explicacion: 'Movimientos de inventario entre bodegas y ajustes hechos por conteo físico en el período.' }
      );
    }

    // 3. Gráficas SVG con frase de lectura debajo
    // «Ver detalle» de cada barra: qué artículos, movimientos, compras o pedidos hay detrás (los mismos con que se calculó la barra).
    const unid = (n, a) => `${Math.abs(num(n)).toLocaleString('es-CO')} ${(a && a.unidad) || 'u.'}`;
    const filaArt = a => ({ titulo: a.nombre, sub: [`Bodega ${bodegaDe(a)}`, `Hay ${unid(a.cantidad, a)}`, `mín. ${num(a.minimo)}`].join(' · '), valor: cop(num(a.cantidad) * num(a.costo)), n: num(a.cantidad) * num(a.costo) });
    const filaArtCuenta = a => Object.assign(filaArt(a), { n: 1 });
    const filaMov = m => { const a = artPorId(m.articuloId); return { titulo: m.articulo || (a && a.nombre) || 'Artículo', sub: [unid(m.cantidad, a), m.proyecto || '', m.persona ? 'Recibió ' + m.persona : '', A().fechaHora(m.fecha), bodegaMov(m) || ''].filter(Boolean).join(' · '), valor: cop(costoDe(m)), n: costoDe(m) }; };
    const filaComp = c => ({ titulo: c.que || 'Compra', sub: [lineasDe(c).length > 1 ? cuentaLineas(lineasDe(c)) : cantTxt(c.cantidad, c.unidad), c.pide ? 'Pidió ' + c.pide : '', c.fechaCompra || c.fechaPedido ? A().fechaCorta(c.fechaCompra || c.fechaPedido) : '', (EST_CO[c.estado] || [c.estado])[0]].filter(Boolean).join(' · '), valor: cop(valC(c) || num(c.valorReal || c.valorAprox)), n: valC(c) });
    const filaCompCuenta = c => Object.assign(filaComp(c), { valor: cop(num(c.valorReal || c.valorAprox)), n: 1 });
    const filaSol = s => ({ titulo: s.articulo || 'Pedido', sub: [cantidadSolicitud(s), s.pide ? 'Pidió ' + s.pide : '', s.proyecto || '', A().fechaCorta(s.fecha)].filter(Boolean).join(' · '), valor: '', n: 1 });
    const bodCons = bod === 'Todas' ? '' : bod;
    const consInv = valoresFn => d => () => abrirConsultarCon({ per: 'fechas', desde: per.desde, hasta: per.hasta, valores: Object.assign({ bodega: bodCons }, valoresFn(d)) });
    const graficas = [];
    if (incBod) {
      const datosVal = bod === 'Todas'
        ? valorPorBod.map(x => ({ t: x.b, n: x.val, items: articulos().filter(a => bodegaDe(a) === x.b) }))
        : agrupar(arts, a => a.categoria || 'Otro', a => num(a.cantidad) * num(a.costo)).slice(0, 8).map(([t, n]) => ({ t, n, items: arts.filter(a => (a.categoria || 'Otro') === t) }));
      const topVal = datosVal.slice().sort((a, b) => b.n - a.n)[0];
      const lectVal = valorTotal > 0 && topVal
        ? (bod === 'Todas'
          ? `La mayor parte del valor en bodega está en ${topVal.t}: ${cop(topVal.n)} (${Math.round((topVal.n / valorTotal) * 100)} % del total).`
          : `La categoría con mayor valor en ${bod} es ${topVal.t}: ${cop(topVal.n)} (${Math.round((topVal.n / valorTotal) * 100)} % del total).`)
        : 'El inventario no tiene valor registrado en esta vista.';
      graficas.push({
        titulo: bod === 'Todas' ? 'Valor del inventario por bodega (hoy)' : `Valor del inventario en ${bod} por categoría (hoy)`,
        tipo: 'barras', formato: 'dinero', lectura: lectVal, datos: datosVal, unidad: ['artículo', 'artículos'], fila: filaArt
      });
      const pctBien = arts.length ? Math.round((bien.length / arts.length) * 100) : 0;
      graficas.push({
        titulo: 'Estado actual de los artículos (hoy)', tipo: 'barras', formato: 'entero',
        lectura: arts.length ? `${bien.length} de ${pl(arts.length, 'artículo está', 'artículos están')} bien (${pctBien} %); ${bajos.length} bajo del mínimo y ${agotados.length} agotado${agotados.length === 1 ? '' : 's'}.` : 'Sin artículos registrados en esta bodega.',
        unidad: ['artículo', 'artículos'], fila: filaArtCuenta,
        datos: [
          { t: 'Bien', n: bien.length, tono: 'verde', items: bien },
          { t: 'Bajo del mínimo', n: bajos.length, tono: 'naranja', items: bajos },
          { t: 'Agotado', n: agotados.length, tono: 'rojo', items: agotados }
        ]
      });
      if (salPorProy.length && salVal > 0) {
        const topP = salPorProy[0];
        graficas.push({
          titulo: 'Consumo de bodega por proyecto', tipo: 'barras', formato: 'dinero',
          lectura: `La mayor parte del consumo fue de ${topP[0]}: ${cop(topP[1])} (${Math.round((topP[1] / salVal) * 100)} % del total de salidas).`,
          datos: salPorProy.slice(0, 6).map(([t, n]) => ({ t, n, items: salPer.filter(m => (nombreProyecto(m) || 'Sin proyecto') === t) })),
          unidad: ['salida', 'salidas'], fila: filaMov,
          consultar: consInv(d => ({ tipo: 'salidas', proyecto: d.t === 'Sin proyecto' ? '' : d.t }))
        });
      }
    }
    if (incCom) {
      if (compPorCat.length && totalCompPer > 0) {
        const topCat = compPorCat[0];
        graficas.push({
          titulo: 'Compras del período por categoría', tipo: 'barras', formato: 'dinero',
          lectura: `La categoría con más gasto en compras fue ${topCat[0]}: ${cop(topCat[1])} (${Math.round((topCat[1] / totalCompPer) * 100)} % del total).`,
          datos: compPorCat.slice(0, 8).map(([t, n]) => ({ t, n, items: compHechasPer.filter(c => (c.categoria || 'Otro') === t) })),
          unidad: ['compra', 'compras'], fila: filaComp,
          consultar: consInv(d => ({ tipo: 'compras', categoria: d.t === 'Otro' ? '' : d.t }))
        });
      }
      if (!incBod) {
        const datosEstC = [
          { t: 'Por autorizar', n: compPorAut.length, tono: 'naranja', items: compPorAut },
          { t: 'Falta comprar', n: compFaltaComprar.length, tono: 'azul', items: compFaltaComprar },
          { t: 'Falta recibir', n: compFaltaRecibir.length, tono: 'azul', items: compFaltaRecibir },
          { t: 'Sin autorizar', n: compSinAutPend.length, tono: 'rojo', items: compSinAutPend }
        ];
        const totEstC = datosEstC.reduce((s, x) => s + x.n, 0);
        graficas.push({
          titulo: 'Compras en curso por etapa (hoy)', tipo: 'barras', formato: 'entero',
          lectura: totEstC ? `Hoy hay ${pl(totEstC, 'compra', 'compras')} abiertas o por revisar entre las distintas etapas.` : 'No hay compras pendientes ni abiertas hoy.',
          datos: datosEstC, unidad: ['compra', 'compras'], fila: filaCompCuenta
        });
      }
    }
    if (incPed && topPedidos.length) {
      const totTop = topPedidos.reduce((s, x) => s + x.unidades, 0);
      graficas.push({
        titulo: '5 artículos más pedidos en el período', tipo: 'barras', formato: 'entero',
        lectura: `El artículo más solicitado fue ${topPedidos[0].nombre} con ${topPedidos[0].unidades} unidades (${totTop ? Math.round((topPedidos[0].unidades / totTop) * 100) : 0} % de los 5 más pedidos).`,
        datos: topPedidos.map(x => ({ t: x.nombre, n: x.unidades, items: x.items || [] })),
        unidad: ['pedido', 'pedidos'], fila: it => (it.tipo ? Object.assign(filaMov(it), { n: Math.abs(num(it.cantidad)) }) : Object.assign(filaSol(it), { n: Math.abs(num(it.cantidad)) })),
        resumen: items => `${pl(items.length, 'registro', 'registros')} · ${items.reduce((t, it) => t + Math.abs(num(it.cantidad)), 0)} unidades`
      });
    } else if (incPed && !incBod && !incCom) {
      graficas.push({
        titulo: 'Pedidos de material en el período', tipo: 'barras', formato: 'entero',
        lectura: solsLlegPer.length ? `De ${pl(solsLlegPer.length, 'pedido llegado', 'pedidos llegados')}, ${solsEntPer.length} se entregaron y ${solsRechPer.length} no se entregaron.` : 'No llegaron pedidos de material en este período.',
        unidad: ['pedido', 'pedidos'], fila: filaSol,
        datos: [
          { t: 'Entregados', n: solsEntPer.length, tono: 'verde', items: solsEntPer },
          { t: 'En espera (hoy)', n: solsPend.length, tono: 'naranja', items: solsPend },
          { t: 'No se entregó', n: solsRechPer.length, tono: 'rojo', items: solsRechPer }
        ]
      });
    }

    // 4. Lo que se hizo
    const hecho = [];
    if (incBod && (entPer.length || salPer.length)) hecho.push(`Movimientos: ${pl(entPer.length, 'entrada', 'entradas')} (${entCant} u., ${cop(entVal)}) y ${pl(salPer.length, 'salida', 'salidas')} (${salCant} u., ${cop(salVal)}).`);
    if (incPed && (solsLlegPer.length || solsEntPer.length)) hecho.push(`Pedidos de material: ${solsLlegPer.length} llegados, ${solsEntPer.length} entregados y ${solsRechPer.length} rechazados${promRespDias != null ? ` (respuesta promedio: ${promRespDias.toLocaleString('es-CO')} días)` : ''}.`);
    if (incCom && (compHechasPer.length || compPedPer.length)) hecho.push(`Compras: ${compPedPer.length} pedidas, ${compAutPer.length} autorizadas, ${compRecPer.length} recibidas · ejecutado ${cop(totalCompPer)}${compPorCat.length ? ' (' + compPorCat.slice(0, 4).map(([k, v]) => `${k}: ${cop(v)}`).join(', ') + ')' : ''}.`);
    if (incBod && trasPer) hecho.push(`Traslados entre bodegas: ${pl(trasPer, 'traslado registrado', 'traslados registrados')}.`);
    if (incBod && contPer.length) hecho.push(`Conteos físicos: ${pl(contPer.length, 'ajuste', 'ajustes')} con diferencia neta de ${difContUnid > 0 ? '+' : ''}${difContUnid} unidades (${cop(difContVal)}).`);
    if (incPed && topPedidos.length) hecho.push(`Más pedidos: ${topPedidos.map(x => `${x.nombre} (${x.unidades})`).join(' · ')}.`);

    // 5. Pendiente y alertas
    const alertas = [];
    if (incBod) {
      agotados.forEach(a => alertas.push({ nivel: 'rojo', txt: `${a.nombre} (${bodegaDe(a)}): agotado (mínimo ${num(a.minimo)} ${a.unidad})${compraAbierta(a.id) ? ' · compra en curso' : ' · sin compra abierta'}.` }));
    }
    if (incCom) {
      compSinAutPend.forEach(c => alertas.push({ nivel: 'rojo', txt: `Compra sin autorización sin revisar: ${c.que} (${cop(valC(c))}, ${c.proveedor || 'sin proveedor'}).` }));
      compSobrecosto.forEach(c => alertas.push({ nivel: 'rojo', txt: `Sobrecosto en compra «${c.que}»: pagado ${cop(c.valorReal)} frente a ${cop(c.valorAprox)} autorizado (+${sobrecosto(c).pct} %).` }));
    }
    if (incPed && solsPendViejos.length) {
      alertas.push({ nivel: 'naranja', txt: `${pl(solsPendViejos.length, 'pedido de material lleva', 'pedidos de material llevan')} más de 2 días en espera (${solsPendViejos.slice(0, 3).map(s => s.articulo).join(', ')}).` });
    }
    if (incCom && compPorAut.length) {
      alertas.push({ nivel: 'naranja', txt: `${pl(compPorAut.length, 'compra espera', 'compras esperan')} autorización por ${cop(compPorAut.reduce((s, c) => s + valC(c), 0))}.` });
    }
    if (incBod && bajos.length) {
      alertas.push({ nivel: 'naranja', txt: `${pl(bajos.length, 'artículo bajo', 'artículos bajos')} del mínimo: ${bajos.slice(0, 4).map(a => `${a.nombre} (${bodegaDe(a)}: ${num(a.cantidad)}/${num(a.minimo)})`).join(', ')}${bajos.length > 4 ? '…' : ''}.` });
    }
    if (incBod && sinConteoA.length) {
      alertas.push({ nivel: 'naranja', txt: `${pl(sinConteoA.length, 'artículo clase A', 'artículos clase A')} sin conteo en más de 30 días (${sinConteoA.slice(0, 3).map(x => x.a.nombre).join(', ')}).` });
    }

    // 6. Recomendaciones automáticas (3 a 6, con Quién y Por qué)
    const recomendaciones = [];
    const agregarRec = (txt, porque, quien) => { if (recomendaciones.length < 6) recomendaciones.push({ txt, porque, quien }); };
    if (incBod) {
      agotados.forEach(a => {
        const sob = sobraEnOtras(a);
        if (sob.length) {
          const o = sob[0];
          agregarRec(`Trasladar ${a.nombre} desde ${o.bod} hacia ${bodegaDe(a)}`,
            `En ${bodegaDe(a)} está agotado (mínimo ${num(a.minimo)} ${a.unidad}) y en ${o.bod} hay ${cantTxt(o.x.cantidad, o.x.unidad)} (sobran ${o.sobra} por encima de su mínimo).`, 'Bodega');
        }
      });
      const agotSinCompra = agotados.filter(a => !compraAbierta(a.id));
      if (agotSinCompra.length) {
        const a0 = agotSinCompra.find(a => solsTodas.some(s => lineasSolicitud(s).some(l => l.articuloId === a.id))) || agotSinCompra[0];
        const nPed = solsTodas.filter(s => lineasSolicitud(s).some(l => l.articuloId === a0.id)).length;
        agregarRec(`Pedir reposición de ${agotSinCompra.slice(0, 2).map(a => `${a.nombre} (${bodegaDe(a)})`).join(' y ')}`,
          `${agotSinCompra.length === 1 ? 'Está agotado' : 'Están agotados'} sin compra en curso${nPed ? ` y ${a0.nombre} tiene ${pl(nPed, 'pedido registrado', 'pedidos registrados')}` : ''}.`, 'Bodega');
      }
    }
    if (incCom && compSinAutPend.length) {
      const c0 = compSinAutPend[0];
      agregarRec(`Revisar y cerrar la compra sin autorización de «${c0.que}»`,
        `Se pagaron ${cop(valC(c0))} sin aprobación previa y sigue pendiente de revisión.`, 'Coordinador de compras o Gerente general');
    }
    if (incBod && sinConteoA.length) {
      const s0 = sinConteoA[0];
      agregarRec(`Programar conteo físico de artículos clase A (${sinConteoA.slice(0, 3).map(x => x.a.nombre).join(', ')})`,
        `Son artículos de alto valor de consumo y llevan ${s0.hace != null ? `${s0.hace} días` : 'sin registro'} desde el último conteo (meta clase A: cada 30 días).`, 'Bodega');
    }
    if (incPed && solsPendViejos.length) {
      agregarRec(`Despachar ${pl(solsPendViejos.length, 'pedido de material atrasado', 'pedidos de material atrasados')}`,
        `Llevan más de 2 días en espera (${solsPendViejos.slice(0, 2).map(s => `${s.articulo} para ${s.pide}`).join('; ')}).`, 'Bodega');
    }
    if (incCom && compPorAut.length) {
      const faltaGer = compPorAut.some(c => c.estado === 'por-gerente' || autorizadorDe(c) === 'gerente');
      agregarRec(`Destrabar ${pl(compPorAut.length, 'compra pendiente', 'compras pendientes')} de autorización`,
        `Suman ${cop(compPorAut.reduce((s, c) => s + valC(c), 0))} y frenan la reposición.`, faltaGer ? 'Coordinador de compras y Gerente general' : 'Coordinador de compras');
    }
    if (incCom && compFaltaComprar.length) {
      agregarRec(`Ejecutar ${pl(compFaltaComprar.length, 'compra ya autorizada', 'compras ya autorizadas')}`,
        `Ya cuentan con autorización (${compFaltaComprar.slice(0, 2).map(c => c.que).join(', ')}) y esperan registro de compra.`, 'Compras');
    }
    if (incCom && compFaltaRecibir.length) {
      agregarRec(`Confirmar la recepción de ${pl(compFaltaRecibir.length, 'compra ya pagada', 'compras ya pagadas')}`,
        `Fueron compradas (${compFaltaRecibir.slice(0, 2).map(c => c.que).join(', ')}) y falta registrar su entrada.`, 'Bodega');
    }
    if (incBod && bajos.length) {
      agregarRec(`Revisar reposición de ${pl(bajos.length, 'artículo bajo', 'artículos bajos')} del mínimo`,
        `${bajos.slice(0, 3).map(a => `${a.nombre} (${num(a.cantidad)}/${num(a.minimo)})`).join(', ')}.`, 'Bodega');
    }

    // 7. Temas para decidir en la reunión
    const temas = alertas.slice(0, 5).map(a => a.txt);

    // 8. Anexo según las partes incluidas.
    const compsAnexo = compsTodas.filter(c => enR(c.fechaPedido || c.fechaCompra, per) || enR(c.fechaCompra, per));
    let anexo;
    if (incBod) {
      anexo = {
        titulo: 'Detalle de artículos en inventario',
        columnas: ['Artículo', 'Bodega', 'Categoría', 'Hay', 'Mín.', 'Costo', 'Valor', 'Estado', 'Últ. conteo'],
        filas: arts.map(a => [
          a.nombre, bodegaDe(a), a.categoria, `${num(a.cantidad)} ${a.unidad}`, num(a.minimo),
          cop(a.costo), cop(num(a.cantidad) * num(a.costo)), (EST_ART[estadoArt(a)] || [estadoArt(a)])[0],
          ultimoConteoDe(a) ? App.fechaCorta(ultimoConteoDe(a)) : 'Nunca'
        ])
      };
    } else if (incCom) {
      anexo = {
        titulo: 'Detalle de compras del período', maxFilas: LIMITE_LINEAS,
        columnas: ['Fecha', 'Qué', 'Categoría', 'Estado', 'Pidió', 'Proveedor', 'Valor'],
        filas: compsAnexo.flatMap(c => lineasDe(c).map(l => [
          App.fechaCorta(c.fechaCompra || c.fechaPedido) || '—', l.que + ' · ' + cantTxt(l.cantidad, l.unidad), l.categoria || c.categoria || 'Otro',
          (EST_CO[c.estado] || [c.estado])[0], c.pide || '', c.proveedor || '—', cop(l.valor)
        ]))
      };
    } else {
      anexo = {
        titulo: 'Detalle de pedidos de material del período', maxFilas: LIMITE_LINEAS,
        columnas: ['Fecha', 'Bodega', 'Artículo', 'Cantidad', 'Pidió', 'Proyecto', 'Estado'],
        filas: solsLlegPer.flatMap(s => lineasSolicitud(s).map(l => [
          App.fechaCorta(s.fecha) || '—', bodegaSol(s), l.articulo, cantTxt(cantLinea(l), l.unidad),
          s.pide || '', s.proyecto || '—', (EST_SOL[s.estado] || [s.estado])[0]
        ]))
      };
    }

    // 9. Hojas de detalle para el Excel (solo de las secciones incluidas)
    const subDet = `${per.etiqueta} · ${bod === 'Todas' ? 'Todas las bodegas' : 'Bodega ' + bod}. Datos de ejemplo.`;
    const hojasExcel = [];
    if (incBod) {
      hojasExcel.push(
        window.Excel.deObjetos('Artículos', 'Artículos en inventario', subDet, arts.map(a => ({
          Artículo: a.nombre, Bodega: bodegaDe(a), Categoría: a.categoria, Ubicación: a.ubicacion || '',
          Cantidad: num(a.cantidad), Unidad: a.unidad, Mínimo: num(a.minimo), Máximo: num(a.maximo),
          'Costo unitario': num(a.costo), 'Valor en bodega': num(a.cantidad) * num(a.costo),
          Estado: (EST_ART[estadoArt(a)] || [estadoArt(a)])[0], 'Último conteo': ultimoConteoDe(a) || 'Nunca'
        }))),
        window.Excel.deObjetos('Movimientos', 'Movimientos del período', subDet, movsPer.map(m => ({
          Fecha: fechaLocal(m.fecha, true) || m.fecha, Bodega: bodegaMov(m), Tipo: m.tipo,
          Motivo: MOTIVO_MOV[m.motivo] || m.motivo, Artículo: m.articulo, Cantidad: num(m.cantidad),
          'Costo unitario': num(m.costoUnit), Valor: costoDe(m), Saldo: num(m.saldo),
          Persona: m.persona || '', Proyecto: m.proyecto || '', Registró: m.por || '', Nota: m.nota || ''
        })))
      );
    }
    if (incPed) {
      hojasExcel.push(
        window.Excel.deObjetos('Pedidos de material', 'Pedidos de material del período', subDet, solsLlegPer.map(s => ({
          Fecha: fechaLocal(s.fecha, true) || s.fecha, Bodega: bodegaSol(s), Artículo: s.articulo,
          Cantidad: num(s.cantidad), Pidió: s.pide, Proyecto: s.proyecto || '', 'Para qué': s.paraQue || '',
          Estado: (EST_SOL[s.estado] || [s.estado])[0], Entregó: s.entregadaPor || '',
          'Fecha respuesta': s.fechaEntrega ? (fechaLocal(s.fechaEntrega, true) || s.fechaEntrega) : '', Motivo: s.motivo || ''
        })))
      );
    }
    if (incCom) {
      hojasExcel.push(
        window.Excel.deObjetos('Compras', 'Compras del período', subDet, compsAnexo.map(c => ({
          'Fecha pedido': c.fechaPedido || '', 'Fecha compra': c.fechaCompra || '', Qué: c.que,
          Categoría: c.categoria || '', Bodega: bodegasCompra(c).join(', '), Estado: (EST_CO[c.estado] || [c.estado])[0],
          Pidió: c.pide || '', Autorizó: c.autoriza || '', Proveedor: c.proveedor || '',
          'Valor aprox.': num(c.valorAprox), 'Valor pagado': num(c.valorReal)
        })))
      );
    }
    if (incPed) {
      hojasExcel.push(
        window.Excel.deObjetos('Más pedidos', '5 artículos más pedidos en el período', subDet, topPedidos.map(x => ({
          Artículo: x.nombre, 'Unidades pedidas': x.unidades, 'Número de pedidos': x.pedidos
        })))
      );
    }

    if (incCom) hojasExcel.push(window.Excel.deObjetos('Líneas de compras', 'Artículos de cada compra', subDet, filasExcelCompra(compsAnexo)));
    if (incPed) hojasExcel.push(window.Excel.deObjetos('Líneas de pedidos', 'Artículos de cada pedido', subDet, filasExcelSolicitud(solsLlegPer)));
    return { resumen, cifras, graficas, hecho, alertas, recomendaciones, temas, anexo, hojasExcel };
  }
  function abrirInforme() {
    if (!puedeInforme() || !window.Informes) return;
    const sedeDefecto = perm() === 'bodega' ? window.DEMO.sedeDe(persona()) : 'Todas';
    window.Informes.abrir({
      modulo: 'inventario',
      titulo: 'Inventario',
      sedeLabel: 'Bodega',
      sedes: ['Todas'].concat(BODEGAS),
      sedeDefecto,
      incluirOpciones: INC_INV,
      construir: construirInforme
    });
  }

  function accionesModulo() {
    if (!persona() || perm() === 'no') return [];
    const lista = [];
    if (puedoPedirMaterial()) lista.push({ k: 'pedirMaterial', n: 'Pedir material', ico: 'caja', hacer: () => pedirMaterial() });
    if (puedoPedirCompra()) lista.push({ k: 'pedirCompra', n: hagoCompras() || esGerenteGeneral() ? 'Hacer una compra' : 'Pedir una compra', ico: 'carrito', hacer: () => pedirCompra() });
    if (esBodega()) {
      lista.push(
        { k: 'nuevoArt', n: 'Agregar artículo', ico: 'mas', hacer: () => editarArticulo(null) },
        { k: 'entrada', n: 'Registrar entrada', ico: 'importar', hacer: () => entradaSalida('entrada', '') },
        { k: 'salida', n: 'Registrar salida', ico: 'entrega', hacer: () => entradaSalida('salida', '') }
      );
    }
    if (gestionaProv()) lista.push({ k: 'nuevoProv', n: 'Agregar proveedor', ico: 'mas', hacer: () => formProv(null) });
    return lista;
  }

  const sinTildes = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const numeroOrden = c => (c && c.id ? 'OC-' + String(c.id).replace(/^co-/i, '').slice(-6).toUpperCase() : '');
  function abrirVista(sec, fn) {
    if (A().S.vista !== 'inventario') {
      irA(sec);
      A().S.filtro.inventario = '';
      if ($('qInventario')) $('qInventario').value = '';
      if (A().irA) A().irA('inventario', sec);
    } else if (seccionActual() !== sec) {
      irSeccion(sec);
    }
    if (fn) fn();
  }
  function buscarModulo(q) {
    if (!persona() || perm() === 'no') return [];
    const term = sinTildes(q);
    if (!term) return [];
    const nq = normCod(q);
    const secs = new Set(secciones().map(x => x[0]));
    const out = [];

    if (secs.has('existencias')) {
      const arts = articulos().filter(a => {
        const txt = sinTildes([a.nombre, a.codigo, a.categoria, bodegaDe(a), a.ubicacion].filter(Boolean).join(' '));
        return txt.includes(term) || (nq.length >= 3 && a.codigo && normCod(a.codigo).includes(nq));
      }).sort((a, b) => {
        const aNom = sinTildes(a.nombre).includes(term) || (nq.length >= 3 && a.codigo && normCod(a.codigo).includes(nq)) ? 0 : 1;
        const bNom = sinTildes(b.nombre).includes(term) || (nq.length >= 3 && b.codigo && normCod(b.codigo).includes(nq)) ? 0 : 1;
        return aNom - bNom || String(a.nombre).localeCompare(String(b.nombre), 'es');
      });
      for (const a of arts) {
        if (out.length >= 8) break;
        const disp = a._hay ? (a.hay ? 'Hay' : 'No hay') : textoHay(a);
        out.push({
          titulo: a.nombre,
          sub: [disp, bodegaDe(a), a.categoria, a.codigo ? 'Cód. ' + a.codigo : ''].filter(Boolean).join(' · '),
          ico: 'caja',
          abrir: () => abrirVista('existencias', () => {
            const cur = artPorId(a.id);
            if (cur) verArticulo(cur); else A().toast('Ese artículo ya cambió. Revisa la lista otra vez.');
          })
        });
      }
    }

    if (out.length < 8 && secs.has('compras')) {
      const comps = D().compras.filter(c => {
        if (!(veTodo() || esMio(c))) return false;
        const oc = numeroOrden(c);
        const txt = sinTildes([oc, c.id, c.numero, c.que, ...lineasDe(c).map(l => l.que), c.proveedor, c.proveedorSug, c.pide, c.categoria, ...bodegasCompra(c)].filter(Boolean).join(' '));
        return txt.includes(term) || (nq.length >= 3 && (normCod(oc).includes(nq) || normCod(c.id).includes(nq)));
      }).sort((a, b) => String(b.fechaPedido || b.fechaCompra || '').localeCompare(String(a.fechaPedido || a.fechaCompra || '')));
      for (const c of comps) {
        if (out.length >= 8) break;
        const oc = numeroOrden(c);
        out.push({
          titulo: c.que,
          sub: [oc ? 'Compra ' + oc : 'Compra', (EST_CO[c.estado] || [''])[0], c.proveedor || c.proveedorSug || '', bodegasCompra(c).join(', ')].filter(Boolean).join(' · '),
          ico: 'carrito',
          abrir: () => abrirVista('compras', () => {
            const cur = D().compras.find(x => x.id === c.id);
            if (cur) verCompra(cur); else A().toast('Esa compra ya cambió. Revisa la lista otra vez.');
          })
        });
      }
    }

    if (out.length < 8 && secs.has('solicitudes')) {
      const sols = D().solicitudes.filter(s => {
        if (!(veTodo() || esMio(s))) return false;
        const txt = sinTildes([s.id, s.numero, s.articulo, ...lineasSolicitud(s).map(l => l.articulo), s.pide, s.paraQue, s.proyecto, ...bodegasSol(s)].filter(Boolean).join(' '));
        return txt.includes(term) || (nq.length >= 3 && normCod(s.id).includes(nq));
      }).sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
      for (const s of sols) {
        if (out.length >= 8) break;
        out.push({
          titulo: s.articulo,
          sub: ['Pedido de material', (EST_SOL[s.estado] || [''])[0], bodegaSol(s), veTodo() ? s.pide : ''].filter(Boolean).join(' · '),
          ico: 'entrega',
          abrir: () => abrirVista('solicitudes', () => {
            const cur = D().solicitudes.find(x => x.id === s.id);
            if (cur) verSolicitud(cur); else A().toast('Ese pedido ya cambió. Revisa la lista otra vez.');
          })
        });
      }
    }

    return out;
  }

  /* ---------- enlace directo (#/inventario/compras/<id> y #/inventario/pedidos/<id>) ---------- */
  let enlacePendiente = null;
  window.addEventListener('app:persona-cambio', () => { enlacePendiente = null; });
  function puedeVerRegistro(reg) {
    if (!reg || !persona() || perm() === 'no') return false;
    if (perm() === 'pide') return esMio(reg);
    if (esProyecto()) return esMio(reg) || (!!reg.proyectoId && responsable(reg) === persona().correo);
    return true;
  }
  function avisarEnlace(titulo, texto) {
    abrirAccion({
      titulo,
      sub: texto,
      campos: ''
    });
  }
  function abrirEnlace(tipo, id) {
    const t = tipo === 'pedidos' ? 'pedidos' : 'compras';
    const limpio = String(id || '').trim();
    if (!limpio) return false;
    if (!persona() || perm() === 'no') {
      enlacePendiente = null;
      avisarEnlace('No tienes permiso para ver esto', 'Tu cuenta no tiene acceso a Inventario para abrir este registro.');
      return true;
    }
    enlacePendiente = { tipo: t, id: limpio, sesion: A().S.sesion };
    resolverEnlace();
    return true;
  }
  function resolverEnlace() {
    if (!enlacePendiente || !persona()) return;
    const req = enlacePendiente;
    if (req.sesion !== A().S.sesion) { enlacePendiente = null; return; }
    const col = req.tipo === 'pedidos' ? 'solicitudes' : 'compras';
    if (A().cargando(col) || (esProyecto() && A().cargando('proyectos'))) return;
    enlacePendiente = null;
    const reg = (D()[col] || []).find(x => x.id === req.id);
    if (reg) {
      if (!puedeVerRegistro(reg)) {
        avisarEnlace('No tienes permiso para ver esto', 'Este registro pertenece a otra persona o proyecto.');
        return;
      }
      if (req.tipo === 'pedidos') verSolicitud(reg); else verCompra(reg);
      return;
    }
    if (!esProyecto() && perm() !== 'pide') {
      avisarEnlace('Ya no existe', 'Ese registro fue borrado o el enlace ya no está disponible.');
      return;
    }
    if (typeof window.nube.leerDoc !== 'function') {
      avisarEnlace('No tienes permiso para ver esto', 'No puedes ver este registro o ya no existe.');
      return;
    }
    window.nube.leerDoc(col, req.id).then(doc => {
      if (!persona() || req.sesion !== A().S.sesion) return;
      if (!doc) {
        avisarEnlace('Ya no existe', 'Ese registro fue borrado o el enlace ya no está disponible.');
        return;
      }
      if (!puedeVerRegistro(doc)) {
        avisarEnlace('No tienes permiso para ver esto', 'Este registro pertenece a otra persona o proyecto.');
        return;
      }
      if (!window.Retiros) return;
      doc = window.Retiros.visible(doc, col);
      if (req.tipo === 'pedidos') verSolicitud(doc); else verCompra(doc);
    }, e => {
      if (!persona() || req.sesion !== A().S.sesion) return;
      if (e && e.code === 'permission-denied') {
        avisarEnlace('No tienes permiso para ver esto', 'Tu cuenta no tiene permiso para ver este registro.');
      } else {
        avisarEnlace('Ya no existe', 'No se pudo encontrar ese registro.');
      }
    });
  }
  const tieneEnlacePendiente = () => !!enlacePendiente;

  // Al agrandar o achicar la ventana cruzando los 900 px, la tabla aparece o se vuelve tarjetas.
  try { window.matchMedia('(min-width: 900px)').addEventListener('change', () => { if (A().S.persona && A().S.vista === 'inventario' && seccion === 'existencias') pintar(); }); } catch (e) { /* navegador viejo: se repinta al tocar algo */ }
  window.Inventario = Object.freeze({
    pintar, resumen, tareas, leerFoto, cargarXlsx, fechaLocal, funcion: miFuncion, cantLinea,
    irA, informe: construirInforme, abrirEnlace, tieneEnlacePendiente,
    secciones, seccion: seccionActual, irSeccion, acciones: accionesModulo, buscar: buscarModulo
  });
})();
