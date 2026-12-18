/* nube.js — Conexión de la demo con Firebase (Authentication con correo y clave + Firestore).
   Es nuevo y aparte del de las apps reales: no usa la clave compartida, no manda errores a Slack ni avisos al teléfono.
   Uso desde app.js:  await nube.iniciar(alCambiarSesion)  ·  nube.entrar(rol)  ·  nube.salir()
                      nube.escuchar(coleccion, fn, fnError)  ·  nube.guardar / nube.mezclar / nube.borrar  ·  nube.sembrar(forzar) */
(function () {
  'use strict';
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const COLECCIONES = ['equipos', 'hojas', 'tareasEq', 'proyectos', 'compras', 'articulos', 'existenciasProyecto', 'disponibilidad', 'movimientos', 'solicitudes', 'kits', 'vehiculos', 'novedades', 'entregas', 'tanqueos', 'reservas', 'proveedores', 'reuniones', 'necesidades', 'avisos', 'informesSemanales'];
  let AppMod = null, A = null, FS = null, auth = null, db = null;

  /** ¿config.js ya tiene los datos del proyecto? (si no, la app explica qué falta en vez de fallar). */
  function configLista() {
    const c = window.FIREBASE_CONFIG;
    return !!(c && typeof c === 'object' && c.apiKey && c.projectId && !/PEGA|AQU[IÍ]/i.test(String(c.apiKey) + c.projectId));
  }

  /** Mensaje claro en español para cada error de Firebase. */
  function explicar(e) {
    const c = (e && e.code) || '';
    const t = {
      'auth/network-request-failed': 'No hay conexión a internet. Revisa la señal y vuelve a intentar.',
      'auth/too-many-requests': 'Firebase frenó los intentos por un rato. Espera un minuto y vuelve a intentar.',
      'auth/operation-not-allowed': 'En Firebase falta activar el inicio con correo y contraseña (Authentication).',
      'auth/admin-restricted-operation': 'En Firebase está apagada la creación de cuentas. Actívala o crea las cuentas de prueba a mano.',
      'auth/invalid-api-key': 'La configuración de config.js no es válida. Vuelve a copiarla desde Firebase.',
      'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La configuración de config.js no es válida. Vuelve a copiarla desde Firebase.',
      'auth/clave-distinta': 'Esta cuenta de prueba ya existe en Firebase con otra clave. Bórrala en Authentication y vuelve a entrar.',
      'auth/invalid-credential': 'El correo o la clave no coinciden. Revísalos y vuelve a intentar.',
      'auth/invalid-email': 'Ese correo no está bien escrito.',
      'auth/missing-password': 'Escribe la clave.',
      'auth/weak-password': 'La clave es muy débil. Usa 10 caracteres o más.',
      'auth/password-does-not-meet-requirements': 'La clave no cumple lo que pide la empresa. Usa una frase larga (mínimo 12 caracteres) y vuelve a intentar.',
      'auth/popup-closed-by-user': 'Cerraste la ventana de Google antes de terminar. Toca el botón otra vez.',
      'auth/cancelled-popup-request': 'Ya hay una ventana de Google abierta. Termina ahí o ciérrala y vuelve a intentar.',
      'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permítela y vuelve a intentar.',
      'auth/account-exists-with-different-credential': 'Ese correo ya tiene cuenta con otra forma de entrar. Entra con tu correo y tu clave.',
      'auth/unauthorized-domain': 'En Firebase falta autorizar esta dirección de la app (Authentication > Settings > Authorized domains).',
      'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Toca «Entrar» y escribe tu clave.',
      'cuenta-ya-existe': 'Ese correo ya tiene cuenta: usa "Mandar correo para nueva clave".',
      'auth/requires-recent-login': 'Por seguridad, sal y vuelve a entrar con tu clave temporal para cambiarla.',
      'codigo-malo': 'Ese código no sirve. Pídele al Administrador el código de tu rol y escríbelo tal cual (ejemplo: LOG-7KQ4-M2XP).',
      'permission-denied': 'Firebase no dejó hacer este cambio. Puede que otra persona ya lo cambió (revisa la lista otra vez) o que falte pegar las reglas de firestore.rules en Firestore Database, pestaña Reglas.',
      'articulo-cambio': 'Otra persona movió este artículo mientras lo hacías. No se guardó nada: mira la cantidad que hay ahora y vuelve a intentar.',
      'sin-senal-mov': 'Sin señal: para mover una cantidad la app revisa primero que nadie más la haya cambiado. No se guardó nada; vuelve a intentar cuando tengas señal.',
      'unavailable': 'Sin conexión con la base de datos. Lo que hagas se guarda cuando vuelva la señal.',
      'not-found': 'Ese registro ya no existe. Puede que otra persona lo haya borrado.',
      'sin-sdk': 'Firebase no alcanzó a cargar. Revisa la conexión a internet y toca Reintentar arriba.',
      'falta-sembrar': 'Todavía no hay datos de prueba. Entra una vez con la Jefe de prueba (Carolina Castillo) para cargarlos.',
      'datos-viejos': 'Hay una versión nueva de los datos de prueba. Entra una vez con la Jefe de prueba (Carolina Castillo) para actualizarlos.'
    };
    return t[c] || ('Algo salió mal con Firebase' + (c ? ' (' + c + ')' : '') + '. Vuelve a intentar.');
  }

  /** Carga el SDK, abre Firebase y avisa cada vez que cambia la persona que tiene la sesión. */
  async function iniciar(alCambiarSesion) {
    if (!configLista()) { const e = new Error('Falta la configuración de Firebase'); e.code = 'sin-config'; throw e; }
    const [App, Au, F] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    AppMod = App; A = Au; FS = F;
    const app = App.initializeApp(window.FIREBASE_CONFIG);
    const llave = window.APPCHECK_SITE_KEY;
    if (typeof llave === 'string' && llave.trim()) {
      try {
        const { initializeAppCheck, ReCaptchaV3Provider } = await import(SDK + 'firebase-app-check.js');
        const token = window.APPCHECK_DEBUG_TOKEN;
        if (['localhost', '127.0.0.1'].includes(location.hostname) && typeof token === 'string' && token.trim()) {
          self.FIREBASE_APPCHECK_DEBUG_TOKEN = token;
        }
        initializeAppCheck(app, { provider: new ReCaptchaV3Provider(llave.trim()), isTokenAutoRefreshEnabled: true });
      } catch {
        console.warn('No se pudo iniciar App Check. La app sigue abierta.');
      }
    }
    auth = A.getAuth(app);
    // Caché en disco: lo que se guardó sin señal sobrevive si se cierra la app, y entre pestañas no se pelean. En modo incógnito
    // (o si el navegador no la deja) se usa el Firestore normal.
    try {
      db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    } catch (e) { db = F.getFirestore(app); }
    auth.languageCode = 'es';
    A.getRedirectResult(auth).catch(() => {});   // si volvió de Google por redirección, termina el ingreso
    alCambiarSesionFn = alCambiarSesion;
    A.onAuthStateChanged(auth, u => abrirSesion(u));
  }
  let alCambiarSesionFn = null, oyentePerfil = null, ingresoMarcado = '';
  const yaProbeInvitacion = new Set();
  const conClave = u => (u.providerData || []).length > 0 && u.providerData.every(x => x.providerId === 'password');

  /** Decide qué ve la persona al abrir sesión: prueba, correo sin confirmar, perfil (con su rol y permisos) o «sin perfil». */
  function abrirSesion(u) {
    const alCambiarSesion = alCambiarSesionFn;
    if (oyentePerfil) { oyentePerfil(); oyentePerfil = null; }
    if (!u) { yaProbeInvitacion.clear(); ingresoMarcado = ''; alCambiarSesion(null); return; }
    const prueba = window.DEMO.porCorreo(u.email);
    if (prueba) { alCambiarSesion(prueba); return; }
    // Cuenta real con correo y clave: tiene que confirmar el correo (el enlace que le llega). Con Google ya viene confirmado.
    if (!u.emailVerified && conClave(u)) { alCambiarSesion({ sinConfirmar: true, correo: u.email }); return; }
    // Cuenta real: el rol y los permisos salen de su perfil (usuarios/<uid>), que solo se crea con un código válido o con la
    // invitación que la Jefe hizo a su correo. Se escucha en vivo: si la Jefe le cambia el rol o le quita el acceso, la app cambia al instante.
    let ultimo = '';
    oyentePerfil = FS.onSnapshot(FS.doc(db, 'usuarios', u.uid), { includeMetadataChanges: true }, s => {
      // Mientras Firebase no confirme el perfil recién escrito (código por revisar), no se entra.
      if (s.metadata && s.metadata.hasPendingWrites) return;
      const d = s.exists() ? s.data() : null;
      if (!d && !yaProbeInvitacion.has(u.uid)) {
        // Primera vez: se busca la invitación de su correo. Si hay, se crea el perfil y este mismo oyente lo recibe.
        yaProbeInvitacion.add(u.uid);
        reclamarInvitacion(u).then(ok => { if (!ok) { ultimo = ''; alCambiarSesion({ sinPerfil: true, correo: u.email, sinInvitacion: true }); } });
        return;
      }
      const p = !d ? { sinPerfil: true, correo: u.email, sinInvitacion: true }
        : d.retirado || d.activo !== true ? { sinAcceso: true, correo: u.email, nombre: d.nombre }
        : (window.DEMO.armar(d.rol, d.nombre, u.email, '', { real: true, uid: u.uid, sede: d.sede, extras: d.extras, permisos: d.permisos, funciones: d.funciones, debeCambiarClave: d.debeCambiarClave === true, privacidad: d.privacidad }) || { sinPerfil: true, correo: u.email });
      if (p.real && ingresoMarcado !== u.uid) { ingresoMarcado = u.uid; marcarIngreso(); }
      const firma = JSON.stringify([p.rol, p.nombre, p.sede || '', !!p.sinPerfil, !!p.sinAcceso, !!p.debeCambiarClave, p.extras || [], p.ajustes || {}, p.funciones || {}, window.AVISO_PRIVACIDAD === true ? p.privacidad?.version : null]);
      if (firma !== ultimo) { ultimo = firma; alCambiarSesion(p); }
    }, e => alCambiarSesion({ sinPerfil: true, correo: u.email, error: e && e.code === 'permission-denied' ? '' : explicar(e) }));
  }

  /** Crea el perfil con lo que dice la invitación (nombre, rol y permisos) y la gasta (una sola vez). Devuelve false si no hay invitación. */
  async function reclamarInvitacion(u) {
    const correo = String(u.email || '').toLowerCase(), ref = FS.doc(db, 'invitaciones', correo);
    try {
      const s = await FS.getDoc(ref);
      if (!s.exists()) return false;
      const d = s.data(), b = FS.writeBatch(db);
      const perfil = {
        nombre: d.nombre, correo: u.email, rol: d.rol, codigo: 'invitacion', activo: true, en: new Date().toISOString(),
        permisos: d.permisos && typeof d.permisos === 'object' ? d.permisos : {},
        extras: Array.isArray(d.extras) ? d.extras : []
      };
      if (d.sede) perfil.sede = window.DEMO.sedeDe(d);
      if (d.claveTemporal === true) perfil.debeCambiarClave = true;
      if (d.creadaPor) perfil.creadaPor = String(d.creadaPor);
      b.set(FS.doc(db, 'usuarios', u.uid), perfil);
      b.delete(ref);
      await b.commit();
      return true;
    } catch (e) { return false; }
  }

  /** Confirmar el correo: reenviar el enlace y revisar si ya lo tocó. */
  async function reenviarConfirmacion() {
    if (!auth || !auth.currentUser) { const e = new Error('sin sesión'); e.code = 'sin-sdk'; throw e; }
    await A.sendEmailVerification(auth.currentUser);
  }
  async function yaConfirme() {
    const u = auth && auth.currentUser; if (!u) return false;
    await u.reload();
    if (!u.emailVerified) return false;
    await u.getIdToken(true);   // el permiso nuevo (correo confirmado) viaja en el token: hay que renovarlo
    abrirSesion(auth.currentUser);
    return true;
  }
  /** «Olvidé mi clave»: Firebase manda un correo con el enlace para poner una nueva. */
  async function recuperarClave(correo) {
    if (!auth) { const e = new Error('Firebase no cargó'); e.code = 'sin-sdk'; throw e; }
    await A.sendPasswordResetEmail(auth, String(correo || '').trim());
  }
  /** Entrar con Google (el correo ya viene confirmado). Si el navegador no deja la ventana, se usa la redirección. */
  async function entrarGoogle() {
    if (window.ENTRAR_CON_GOOGLE === false) throw new Error('El ingreso con Google está apagado en esta app.');
    if (!auth) { const e = new Error('Firebase no cargó'); e.code = 'sin-sdk'; throw e; }
    const prov = new A.GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
    try { await A.signInWithPopup(auth, prov); }
    catch (e) { if (e && ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) { await A.signInWithRedirect(auth, prov); return; } throw e; }
  }

  /* ---------- cuentas reales (con el código del rol) ---------- */
  const uid = () => (auth && auth.currentUser ? auth.currentUser.uid : '');
  /** Correo de la sesión (el mismo que las reglas leen en el token). */
  const correo = () => (auth && auth.currentUser && auth.currentUser.email ? auth.currentUser.email : '');
  /** Token de la sesión (lo revisa el Worker del agente para saber que es alguien de la app). */
  const token = () => (auth && auth.currentUser ? auth.currentUser.getIdToken() : Promise.reject(new Error('sin sesión')));
  const limpiarCodigo = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^([A-Z]{3})([A-Z0-9]{4})([A-Z0-9]{4})$/, '$1-$2-$3');
  async function entrarCuenta(correo, clave) {
    if (!auth) { const e = new Error('Firebase no cargó'); e.code = 'sin-sdk'; throw e; }
    await A.signInWithEmailAndPassword(auth, String(correo || '').trim(), clave);
  }
  async function crearCuenta(correo, clave) {
    if (!auth) { const e = new Error('Firebase no cargó'); e.code = 'sin-sdk'; throw e; }
    if (window.DEMO.porCorreo(correo)) { const e = new Error('prueba'); e.code = 'auth/email-already-in-use'; throw e; }
    const c = await A.createUserWithEmailAndPassword(auth, String(correo || '').trim(), clave);
    try { await A.sendEmailVerification(c.user); } catch (e) { /* si falla, en la pantalla de confirmar está el botón para reenviarlo */ }
  }
  /** Genera una clave temporal de 12 caracteres (letras y números, sin parecidos 0/O/o ni 1/l/I/i) con crypto.getRandomValues. */
  function claveTemporalNueva() {
    const MAY = 'ABCDEFGHJKMNPQRSTUVWXYZ', MIN = 'abcdefghjkmnpqrstuvwxyz', NUM = '23456789', TODO = MAY + MIN + NUM;
    const azar = new Uint32Array(24);
    crypto.getRandomValues(azar);
    const chars = [MAY[azar[0] % MAY.length], MIN[azar[1] % MIN.length], NUM[azar[2] % NUM.length]];
    for (let i = 3; i < 12; i++) chars.push(TODO[azar[i] % TODO.length]);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = azar[12 + i] % (i + 1);
      const t = chars[i]; chars[i] = chars[j]; chars[j] = t;
    }
    return chars.join('');
  }
  /** Crea una cuenta con clave temporal en una segunda instancia de Firebase (el Administrador no pierde su sesión),
      manda el correo de invitación (verificación con la dirección de la app), cierra esa sesión y devuelve la clave. */
  async function crearCuentaTemporal(correo) {
    if (!auth || !AppMod || !A) { const e = new Error('Firebase no cargó'); e.code = 'sin-sdk'; throw e; }
    const dir = String(correo || '').trim().toLowerCase();
    if (window.DEMO && window.DEMO.porCorreo(dir)) { const e = new Error('prueba'); e.code = 'cuenta-ya-existe'; throw e; }
    const clave = claveTemporalNueva();
    const existente = typeof AppMod.getApps === 'function' ? AppMod.getApps().find(x => x.name === 'crear') : null;
    const appCrear = existente || AppMod.initializeApp(window.FIREBASE_CONFIG, 'crear');
    const authCrear = A.getAuth(appCrear);
    authCrear.languageCode = 'es';
    if (typeof A.setPersistence === 'function' && A.inMemoryPersistence) {
      try { await A.setPersistence(authCrear, A.inMemoryPersistence); } catch (e) {}
    }
    try {
      const c = await A.createUserWithEmailAndPassword(authCrear, dir, clave);
      const url = typeof location !== 'undefined' && /^https?:/.test(location.origin || '') ? location.origin + location.pathname : '';
      try { await (url ? A.sendEmailVerification(c.user, { url }) : A.sendEmailVerification(c.user)); }
      catch (e) { try { await A.sendEmailVerification(c.user); } catch (e2) {} }
      return clave;
    } catch (e) {
      if (e && e.code === 'auth/email-already-in-use') {
        const x = new Error('Ese correo ya tiene cuenta: usa "Mandar correo para nueva clave".');
        x.code = 'cuenta-ya-existe';
        throw x;
      }
      throw e;
    } finally {
      try { await A.signOut(authCrear); } catch (e) {}
      if (typeof AppMod.deleteApp === 'function') { try { await AppMod.deleteApp(appCrear); } catch (e) {} }
    }
  }
  /** Escribe la fecha del último ingreso en el propio perfil (cuentas reales). */
  async function marcarIngreso() {
    const u = auth && auth.currentUser;
    if (!u || !FS || !db || (window.DEMO && window.DEMO.porCorreo(u.email))) return;
    try { await FS.updateDoc(FS.doc(db, 'usuarios', u.uid), { ultimoIngreso: new Date().toISOString() }); }
    catch (e) {}
  }
  /** Cambia la clave temporal inicial por la clave propia de la persona y apaga `debeCambiarClave`. */
  async function cambiarClaveInicial(nueva) {
    const u = auth && auth.currentUser;
    if (!u || !A || !FS || !db) { const e = new Error('sin sesión'); e.code = 'sin-sdk'; throw e; }
    await A.updatePassword(u, String(nueva || ''));
    await FS.updateDoc(FS.doc(db, 'usuarios', u.uid), { debeCambiarClave: false });
  }
  /** Guarda el perfil con el rol del código. Firebase revisa que el código exista, esté activo y sea de ese rol. */
  async function usarCodigo(nombre, codigo) {
    const u = auth && auth.currentUser;
    const c = limpiarCodigo(codigo), rol = window.DEMO.rolDeCodigo(c);
    if (!u || !rol) { const e = new Error('Código'); e.code = 'codigo-malo'; throw e; }
    // Los códigos de Administrador, Gerente y Jefe son de un solo uso: se borran en la misma escritura que crea el perfil.
    const b = FS.writeBatch(db);
    b.set(FS.doc(db, 'usuarios', u.uid), { nombre: String(nombre || '').trim().slice(0, 60), correo: String(u.email || ''), rol, codigo: c, activo: true, en: new Date().toISOString() });
    const esDir = window.DEMO.esDireccion ? window.DEMO.esDireccion(rol) : ['admin', 'gerente', 'jefe'].includes(rol);
    if (esDir) b.delete(FS.doc(db, 'codigosDireccion', c));
    try { await b.commit(); }
    catch (e) { if (e && e.code === 'permission-denied') { const x = new Error('Código'); x.code = 'codigo-malo'; throw x; } throw e; }
  }
  /** Código nuevo para un rol: 3 letras del rol + 8 caracteres al azar (sin 0, O, 1, I ni L para que no se confundan). */
  function codigoNuevo(rol) {
    const r = window.DEMO.rolDe(rol); if (!r) return '';
    const L = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', a = new Uint32Array(8);
    crypto.getRandomValues(a);
    const x = [...a].map(n => L[n % L.length]).join('');
    return `${r.pref}-${x.slice(0, 4)}-${x.slice(4)}`;
  }

  /** Entra con la cuenta de prueba de ese rol. Si la cuenta todavía no existe en Firebase, la crea (solo la primera vez). */
  async function entrar(quien) {
    // quien: el correo de la persona de prueba (también sirve el rol: entra la primera de ese rol).
    const p = window.DEMO.porCorreo(quien) || window.DEMO.porRol(quien);
    if (!p) throw new Error('Persona desconocida');
    if (!auth) { const e = new Error('Firebase no cargó'); e.code = 'sin-sdk'; throw e; }
    if (auth.currentUser && auth.currentUser.email === p.correo) return p;
    // No se cierra la sesión antes: entrar con otra cuenta la reemplaza directo y así la pantalla de entrada no parpadea.
    try {
      await A.signInWithEmailAndPassword(auth, p.correo, window.DEMO.CLAVE);
    } catch (e) {
      // Con la protección contra enumeración de Firebase, "no existe" y "clave mala" dan el mismo error.
      if (!['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/invalid-login-credentials'].includes(e.code)) throw e;
      try { await A.createUserWithEmailAndPassword(auth, p.correo, window.DEMO.CLAVE); }
      catch (e2) {
        if (e2.code === 'auth/email-already-in-use') {
          // Puede que otro teléfono la haya creado hace un instante: se intenta entrar una vez más antes de culpar a la clave.
          try { await A.signInWithEmailAndPassword(auth, p.correo, window.DEMO.CLAVE); return p; }
          catch (e3) { if (!['auth/invalid-credential', 'auth/wrong-password', 'auth/invalid-login-credentials'].includes(e3.code)) throw e3; }
          const x = new Error('Clave distinta'); x.code = 'auth/clave-distinta'; throw x;
        }
        throw e2;
      }
    }
    return p;
  }

  const salir = () => { yaProbeInvitacion.clear(); ingresoMarcado = ''; return auth ? A.signOut(auth) : Promise.resolve(); };

  /** El Administrador sube la lista de personas o crea una cuenta: una invitación por correo (el documento se llama como el correo, en minúscula). */
  async function invitar(lista, por) {
    // Cada correo requiere comprobar su bloqueo dentro del límite del lote.
    const ahora = new Date().toISOString();
    for (let i = 0; i < lista.length; i += 10) {
      const b = FS.writeBatch(db);
      lista.slice(i, i + 10).forEach(x => {
        const doc = { nombre: x.nombre, rol: x.rol, permisos: x.permisos || {}, extras: x.extras || [], por: String(por || ''), en: ahora };
        if (x.sede) doc.sede = window.DEMO.sedeDe(x);
        if (x.claveTemporal === true) doc.claveTemporal = true;
        if (x.creadaPor) doc.creadaPor = String(x.creadaPor);
        b.set(FS.doc(db, 'invitaciones', String(x.correo || '').trim().toLowerCase()), doc);
      });
      await b.commit();
    }
  }

  /** Escucha una colección en vivo. fn recibe un arreglo de { id, ...datos }. Devuelve la función para dejar de escuchar.
      donde = [campo, valor]: solo los documentos con ese valor (las reglas lo exigen a quien solo puede leer lo suyo). */
  function escuchar(col, fn, fnError, donde) {
    const ref = donde ? FS.query(FS.collection(db, col), FS.where(donde[0], '==', donde[1])) : FS.collection(db, col);
    const alias = col === 'aliasRetiros';
    return FS.onSnapshot(ref, { includeMetadataChanges: alias },
      s => {
        if (alias && (s.metadata?.fromCache || s.metadata?.hasPendingWrites)) return;
        fn(s.docs.map(d => Object.assign({ id: d.id }, d.data())));
      },
      e => { if (fnError) fnError(e); });
  }
  /** Escucha un solo documento en vivo. fn recibe { id, ...datos } o null si no existe. */
  function escucharDoc(col, id, fn, fnError) {
    return FS.onSnapshot(FS.doc(db, col, id),
      s => fn(s.exists() ? Object.assign({ id: s.id }, s.data()) : null),
      e => { if (fnError) fnError(e); });
  }
  /** Lee un solo documento UNA vez. Devuelve { id, ...datos } o null si no existe. */
  async function leerDoc(col, id) {
    const s = await FS.getDoc(FS.doc(db, col, id));
    return s.exists() ? Object.assign({ id: s.id }, s.data()) : null;
  }
  /** Lee una colección entera UNA sola vez (sin quedarse escuchando). Para listas que se miran de vez en cuando, como el historial de permisos. */
  async function leer(col) {
    const s = await FS.getDocs(FS.collection(db, col));
    return s.docs.map(d => Object.assign({ id: d.id }, d.data()));
  }
  const guardar = (col, id, datos) => FS.setDoc(FS.doc(db, col, id), restaurar(datos));
  const mezclar = (col, id, datos) => FS.setDoc(FS.doc(db, col, id), restaurar(datos), { merge: true });
  const borrar = (col, id) => FS.deleteDoc(FS.doc(db, col, id));

  /** Pone los datos de ejemplo. Sin forzar, solo si la base está vacía (demo/estado no existe).
      Con forzar (botón Reiniciar), borra todo lo de las colecciones de la demo y vuelve a sembrar con fechas de hoy. */
  async function sembrar(forzar, rol) {
    const estadoRef = FS.doc(db, 'demo', 'estado');
    if (!forzar) {
      // Se siembra si la base está vacía o si los datos guardados son de una versión anterior de la demo.
      const s = await FS.getDoc(estadoRef);
      if (s.exists() && Number(s.data().version) >= window.DatosDemo.VERSION) return false;
      // Solo la Jefe carga o actualiza los datos de prueba (así lo piden las reglas).
      if (rol !== 'jefe') { const e = new Error('Faltan datos'); e.code = s.exists() ? 'datos-viejos' : 'falta-sembrar'; throw e; }
      if (s.exists()) forzar = true;
    }
    const datos = window.DatosDemo.generar(new Date());
    // Cada artículo y sus vistas se cargan o se retiran juntos. Las reglas cruzan sus datos en el lote.
    const colsArt = ['articulos', 'existenciasProyecto', 'disponibilidad'];
    const sobrantesArt = new Set(), ops = [];
    // Los proyectos no se borran ni se sobrescribe su historial al reiniciar la demo.
    const existentes = await FS.getDocs(FS.collection(db, 'proyectos'));
    existentes.docs.forEach(d => { delete datos.proyectos[d.id]; });
    if (forzar) {
      for (const col of COLECCIONES) {
        if (col === 'proyectos') continue;
        const s = await FS.getDocs(FS.collection(db, col));
        s.docs.forEach(d => {
          if (datos[col]?.[d.id]) return;
          if (colsArt.includes(col)) sobrantesArt.add(d.id);
          else ops.push(['borrar', col, d.id]);
        });
      }
    }
    const gruposArt = [...sobrantesArt].map(id => colsArt.map(col => ['borrar', col, id]))
      .concat(Object.keys(datos.articulos).map(id => colsArt.map(col => ['set', col, id, datos[col][id]])));
    for (let i = 0; i < gruposArt.length; i += 5) await lote(gruposArt.slice(i, i + 5).flat());
    COLECCIONES.filter(col => !colsArt.includes(col)).forEach(col => {
      Object.entries(datos[col] || {}).forEach(([id, v]) => ops.push(['set', col, id, v]));
    });
    ops.push(['set', 'demo', 'estado', { sembrado: new Date().toISOString(), version: window.DatosDemo.VERSION, por: rol || '' }]);
    for (let i = 0; i < ops.length; i += 450) await lote(ops.slice(i, i + 450));
    return true;
  }

  /** Id nuevo para un documento (fecha + azar), legible y ordenable por fecha. */
  const idNuevo = pref => `${pref}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  /** Suma o resta a un número guardado sin pisar lo que otra persona haya cambiado al mismo tiempo. */
  const incremento = n => FS.increment(n);
  /** La hora del servidor de Firebase (no se puede inventar desde el teléfono). */
  const ahoraServidor = () => FS.serverTimestamp();
  async function aceptarPrivacidad(version) {
    const u = auth && auth.currentUser;
    if (!u) throw { code: 'sin-sdk' };
    await FS.updateDoc(FS.doc(db, 'usuarios', u.uid), { privacidad: { version, aceptoEn: ahoraServidor() } });
  }
  /** Varias escrituras que se guardan todas juntas o ninguna. ops: [['set'|'mezclar'|'update'|'borrar', col, id, datos]]. */
  // Al añadir un paso, Firestore exige el historial anterior intacto.
  function restaurar(datos) {
    if (!datos || !window.Retiros) return datos;
    for (const k of ['historial', 'devoluciones', 'items', 'lineas']) {
      if (Array.isArray(datos[k])) datos = { ...datos, [k]: datos[k].map(window.Retiros.original) };
    }
    return datos;
  }
  async function lote(ops) {
    const b = FS.writeBatch(db);
    ops.forEach(([t, col, id, datos]) => {
      const ref = FS.doc(db, col, id);
      datos = restaurar(datos);
      if (t === 'set') b.set(ref, datos); else if (t === 'mezclar') b.set(ref, datos, { merge: true }); else if (t === 'borrar') b.delete(ref); else b.update(ref, datos);
    });
    await b.commit();
  }

  /** Como lote(), pero antes de guardar vuelve a leer los artículos de `vistos` ({ id: { cantidad, costo } } = lo que la persona tenía
      en pantalla) y, si otra persona los movió mientras tanto, no guarda nada y avisa (así el kárdex —saldo, valor y costo— nunca se desajusta). */
  async function loteSeguro(ops, vistos, control) {
    const ids = Object.keys(vistos || {});
    if (!ids.length && !control) return lote(ops);
    try { return await FS.runTransaction(db, async tx => {
      if (control) {
        const s = await tx.get(FS.doc(db, control.col, control.id));
        if (control.crear && s.exists()) return false;
        if (!control.crear && (!s.exists() || s.data().estado !== control.estado
          || (s.data().avance || 0) !== control.avance)) {
          const e = new Error('El registro cambió');
          e.code = 'registro-cambio';
          throw e;
        }
      }
      for (const id of ids) {
        const s = await tx.get(FS.doc(db, 'articulos', id));
        const d = s.exists() ? s.data() : null, v = vistos[id];
        if (!d || Number(d.cantidad || 0) !== Number(v.cantidad || 0) || Number(d.costo || 0) !== Number(v.costo || 0)) { const e = new Error('Cambió'); e.code = 'articulo-cambio'; throw e; }
      }
      ops.forEach(([t, col, id, datos]) => {
        const ref = FS.doc(db, col, id);
        datos = restaurar(datos);
        if (t === 'set') tx.set(ref, datos); else if (t === 'mezclar') tx.set(ref, datos, { merge: true }); else if (t === 'borrar') tx.delete(ref); else tx.update(ref, datos);
      });
      return true;
    }); } catch (e) {
      // Una transacción no se guarda «para después»: sin señal falla. Se dice claro.
      if (e && ['unavailable', 'failed-precondition', 'deadline-exceeded'].includes(e.code)) { const x = new Error('Sin señal'); x.code = 'sin-senal-mov'; throw x; }
      throw e;
    }
  }

  window.nube = Object.freeze({ configLista, explicar, iniciar, entrar, salir, escuchar, escucharDoc, leer, leerDoc, guardar, mezclar, borrar, sembrar, idNuevo, incremento, lote, loteSeguro, COLECCIONES,
    uid, correo, ahoraServidor, token, entrarCuenta, crearCuenta, crearCuentaTemporal, claveTemporalNueva, marcarIngreso, cambiarClaveInicial, aceptarPrivacidad, usarCodigo, codigoNuevo, limpiarCodigo, entrarGoogle, reenviarConfirmacion, yaConfirme, invitar, recuperarClave });
})();
