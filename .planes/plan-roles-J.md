# Fase J — Rol Administrador, Jefe que ve y aprueba, Gerente con resumen simple, cuentas con clave temporal y marca DEMO

Fecha: 14-dic-2026. Pidió y decidió: Jeiler. Planeó: Claude. Ejecuta: Gemini (con debate antes). Revisa: Claude.
Rama: `desarrollo` de la demo (`C:\Users\upetrobras\demo control\demo-app-control`). Después se copia a la app real.

## Por qué
Jeiler va a empezar a usar la **app real** (`C:\Users\upetrobras\proyectos\control-real`, repo privado, Firebase
`control-real-dac8c`, https://control-real-dac8c.web.app, en blanco). Antes quiere ordenar los roles:
- Hoy la **Jefe** hace todo (crea cuentas, registra novedades, edita equipos…). Debe **ver con detalle y aprobar**,
  no hacer el trabajo del día a día ni manejar cuentas.
- Hoy el **Gerente** ve demasiado detalle (Consultar, listas, cosas técnicas). Debe ver un **resumen del mes simple**;
  si necesita algo más, le pregunta a la Jefe.
- Falta un rol de confianza, el **Administrador**, que **crea y maneja las cuentas** (rol, permisos, sede, acceso) y
  **ve todo para revisar y ayudar, sin operar**.
- Crear cuentas como en una empresa: el Administrador escribe el correo de la persona, le da rol y permisos, la app crea
  la cuenta con **clave temporal**, le llega un **correo de invitación**, entra con esa clave y **la app la obliga a poner
  su propia clave** antes de seguir.
- La demo y la app real se confunden al presentar: la demo debe decir claramente **DEMO**.

## Decisiones de Jeiler (14-dic-2026), no se discuten
1. **Jefe = ver y aprobar.** Ve todo con detalle, historial, Consultar e informes. Sigue **aprobando / autorizando /
   rechazando / decidiendo** lo que hoy aprueba. **No registra** nada del día a día: ni novedades, tanqueos, salidas o
   llegadas de carros; ni crear/editar/entregar/recibir/dar de baja equipos; ni movimientos, conteos o ajustes de bodega;
   ni crear compras o pedidos a nombre de otros. **No maneja cuentas** (eso pasa al Administrador).
   Excepción de la DEMO: la Jefe de **prueba** sigue cargando y reiniciando los datos de ejemplo (`nube.sembrar`).
2. **Gerente = resumen del mes simple.** En cada módulo solo un «Resumen del mes» corto (pocas cifras grandes y una
   gráfica, sin listas largas), y el Informe general en PDF. **Sin Consultar, sin Cuadre, sin tablas, sin «Ver detalle»,
   sin Panorama de «Necesita atención».** Sigue pudiendo **pedir material y compras**, y el **Gerente general** (extra
   `general`) sigue **autorizando las compras grandes** (las que pasan del monto). Nada técnico a la vista.
3. **Administrador = ve todo, no opera.** Ve todos los módulos como «solo ver» (sin botones de registrar ni aprobar) y
   tiene el panel de cuentas («Personas y permisos», ahora suyo). Su código se crea **solo en la consola de Firebase**
   (`codigosDireccion`, igual que Jefe y Gerente). Rol `admin`, texto «Administrador», prefijo de código `ADN`.
4. **Las claves nunca se ven.** Firebase las guarda cifradas: nadie puede leerlas. El Administrador puede: mandar el
   correo de «pon una clave nueva», pausar / reactivar, cambiar rol, permisos y sede, y ver último ingreso y si ya
   cambió la clave temporal.
5. **Java portátil** instalado para las pruebas de reglas (ver «Cómo correr las pruebas»).

## Lo que ya existe (no reinventar)
- `personas.js`: `ROLES` (rol, area, rolTxt, cargo, pref, permisos por módulo), `EXTRAS`, `FUNCIONES`, personas de
  prueba (`rol.nombre.apellido@example.com`, clave pública `CLAVE_DEMO`), `rolDeCodigo`, `queVe`.
- `gente.js`: panel «Personas y permisos» (hoy solo la Jefe con cuenta propia): invitaciones por Excel
  (`invitaciones/<correo>`), cambiar rol/permisos/extras/acceso, códigos de rol, plantillas de rol (`plantillasRol`),
  auditoría (`auditoriaPermisos`), interruptor de personas de prueba (`ajustesApp/seguridad`).
- `nube.js`: `crearCuenta`, `entrarCuenta`, `entrarGoogle`, `reclamarInvitacion` (al entrar por primera vez, la persona
  toma su invitación y se crea `usuarios/<uid>` con su rol), `usarCodigo`, `recuperarClave`, `reenviarConfirmacion`,
  `yaConfirme`, `sembrar` (datos de ejemplo, solo Jefe de prueba).
- `firestore.rules` (≈1175 líneas, cerca del límite de 1000 expresiones: escribir funciones cortas y poner primero el
  caso común): `esPrueba()`, `esCuenta()` (correo confirmado + perfil activo), `rol()`, `esJefe()`, `esDireccion()`,
  `codigosDireccion` (solo consola), `usuarios`, `invitaciones`, `plantillasRol`, `auditoriaPermisos`, `codigos`.
- Pruebas: `pruebas/reglas.mjs` (emulador, ≈2225 líneas), `pruebas/matriz.mjs` (matriz de roles), `pruebas/prueba.mjs`
  (≈6500 líneas, pantalla), `pruebas/mejoras.mjs`, `pruebas/navegacion.mjs`, `pruebas/fase-i.mjs`, `pruebas/camara.mjs`.
- Navegación de la Fase H/I: `nav.js` (menú, buscador, «+», barra de abajo), `panorama.js` (Panorama de Jefe/Gerente/
  Consulta), cada módulo expone `secciones()`, `acciones()`, `buscar()`, `irSeccion()`.
- Guía: `GUIA-DE-LA-APP.md` (sección 18 «Quién hace qué», la matriz) y `SEGURIDAD.md`.

## Contrato entre piezas
- Rol nuevo `admin`: en `ROLES` con `permisos: { equipos: 'ver', inventario: 'ver', vehiculos: 'ver', reuniones: 'ver' }`,
  `area: 'Dirección'`, `rolTxt: 'Administrador'`, `cargo: 'Administrador de la app (cuentas y permisos)'`, `pref: 'ADN'`.
  `esDireccion(r)` incluye `admin` (sus códigos solo desde la consola). Persona de prueba nueva:
  `admin.andrea.rincon@example.com`, «Andrea Rincón» (inventada), unidad Dirección, sede Bogotá.
- Quién maneja cuentas: función `gestionaCuentas(persona)` = rol `admin` (cuenta propia **o** de prueba en la demo,
  para poder mostrarlo). La Jefe **ya no**. Nadie cambia desde la app a un Administrador, Jefe o Gerente (solo consola).
- Perfil `usuarios/<uid>` suma: `debeCambiarClave` (bool), `ultimoIngreso` (ISO, lo escribe la propia persona al
  entrar), `creadaPor` (uid del Administrador). Invitación `invitaciones/<correo>` suma `claveTemporal: true` cuando la
  cuenta se creó con clave temporal (nunca se guarda la clave).
- Niveles por módulo: `jefe` sigue siendo el nivel de la Jefe pero ahora significa **ve todo + aprueba**; `gerente`
  significa **solo resumen del mes** (+ pedir material/compras; Gerente general autoriza compras grandes).
- Marca DEMO: solo cuando `window.PERSONAS_PRUEBA !== false` (la app real tiene `false`).

## Pieza: Reglas de Firebase
nivel: dificil
archivos: firestore.rules, pruebas/reglas.mjs, pruebas/matriz.mjs
1. Rol `admin` en `ROLES()` y en el patrón de correos de prueba; `esAdmin()`; `esDireccion` incluye `admin`.
2. Cuentas: lo que hoy puede la Jefe en `usuarios`, `invitaciones`, `plantillasRol`, `auditoriaPermisos`, `codigos`,
   `ajustesApp/seguridad` pasa al **Administrador** (y la Jefe lo pierde). El Administrador no puede tocar perfiles de
   `admin`, `jefe` ni `gerente`, ni darse más a sí mismo. Cada persona puede escribir **solo** en su perfil
   `ultimoIngreso` y pasar `debeCambiarClave` de `true` a `false` (nunca al revés ni otros campos).
3. Jefe: quitarle las **escrituras operativas** (crear/editar/borrar en novedades, tanqueos, entregas/salidas/llegadas,
   equipos, hojas/actas como autora, movimientos, conteos, artículos, compras a nombre de otros…). Mantener las de
   **aprobar/autorizar/rechazar/decidir** (por ejemplo autorizar reuniones, revisar actas, aprobar pedidos de carro si hoy
   los aprueba) y la carga de datos de ejemplo de la Jefe **de prueba**. Antes de cambiar, escribe en tu reporte la lista
   de cada `allow` de la Jefe con «APRUEBA» u «OPERA» y por qué.
4. Administrador: lectura de todo lo que lee la Jefe; ninguna escritura en los módulos.
5. Gerente: no cambia en las reglas (lo de «solo resumen» es de pantalla), salvo que pierda escrituras que no correspondan.
6. No pasar el límite de expresiones; si algo se repite, función corta.
7. `pruebas/reglas.mjs` y `pruebas/matriz.mjs`: actualizar a la matriz nueva y agregar casos: Administrador crea
   invitación y cambia rol de un Colaborador (sí), cambia a una Jefe o a otro Administrador (no), escribe un equipo (no);
   Jefe crea invitación (no), registra una novedad (no), autoriza lo que aprueba (sí); persona cambia su `debeCambiarClave`
   a false (sí) y a true (no) y su `rol` (no).

## Pieza: Cuentas y personas
nivel: normal
modelo: gemini-4-neon-high
archivos: personas.js, gente.js, nube.js
1. `personas.js`: rol `admin` y la persona de prueba (contrato). `queVe` de admin: «Ve todo, maneja las cuentas».
   Actualizar textos de la Jefe y el Gerente en `ROLES`/`queVe` según las decisiones.
2. `gente.js`: el panel pasa a ser del **Administrador** (`gestionaCuentas`). Nuevo botón **«Crear cuenta»** (además de
   «Invitar con Excel»): correo, nombre, rol (sin admin/jefe/gerente), sede, plantilla o niveles por módulo, extras.
   Al guardar: crea la invitación (`claveTemporal: true`) y llama `nube.crearCuentaTemporal(correo)`, que devuelve la
   clave temporal y la muestra **una sola vez** en una hoja con botón «Copiar» y el texto «Pásasela a la persona por un
   medio seguro. No se vuelve a mostrar.». Lista de cuentas con: rol, sede, estado, **último ingreso**, «Falta cambiar la
   clave temporal» si aplica, y acciones «Mandar correo para nueva clave» (`nube.recuperarClave`), «Pausar/Reactivar»,
   «Cambiar rol y permisos». Texto fijo: «Las claves no se pueden ver: Firebase las guarda cifradas.»
3. `nube.js`: `crearCuentaTemporal(correo)`: genera una clave de 12 caracteres (letras y números, sin parecidos 0/O,
   1/l, con `crypto.getRandomValues`), crea la cuenta con una **segunda instancia de Firebase** (`initializeApp(cfg,
   'crear')`, así el Administrador no pierde su sesión), le manda desde esa instancia el correo de verificación
   (`sendEmailVerification` con `url` = la dirección de la app: ese es el correo de invitación), cierra esa sesión y
   devuelve la clave. Si el correo ya tiene cuenta: error claro «Ese correo ya tiene cuenta: usa "Mandar correo para nueva
   clave"». `marcarIngreso()`: escribe `ultimoIngreso` en el propio perfil al entrar. `cambiarClaveInicial(nueva)`:
   `updatePassword` + `debeCambiarClave = false`. Al reclamar una invitación con `claveTemporal`, el perfil nace con
   `debeCambiarClave: true`.

## Pieza: App, Inicio, Gerente y marca DEMO
nivel: normal
modelo: gemini-4-neon-high
archivos: app.js, index.html, nav.js, panorama.js, panorama.css, nav.css, demo.css, manifest.webmanifest
1. **Primera entrada con clave temporal:** si el perfil tiene `debeCambiarClave`, antes de entrar a la app se muestra la
   vista «Pon tu propia clave» (nueva clave + repetir, mínimo 12, misma ayuda de siempre). No deja seguir hasta cambiarla.
   Luego entra normal. Llamar `nube.marcarIngreso()` en cada entrada con cuenta propia.
2. **Administrador:** en «Más» del menú y en Inicio, «Personas y permisos» (ya no para la Jefe). Inicio del
   Administrador: tarjetas de cuentas (activas, pausadas, falta cambiar clave, invitaciones sin usar) + los módulos en
   solo ver. Sin «+» de crear en los módulos (sus `acciones()` vienen vacías; si no, ocultarlo).
3. **Gerente:** Inicio con «Resumen del mes» (por módulo, 3 o 4 cifras grandes con su explicación corta y el botón del
   Informe general en PDF). `panorama.js`: el Gerente ya **no** ve «Necesita atención» ni «Lo último que pasó» (solo Jefe
   y Consulta y Administrador). En el menú lateral, el Gerente ve en cada módulo solo «Resumen».
4. **Marca DEMO** (solo con `PERSONAS_PRUEBA !== false`): `<title>` «Control Demo», marca «Control» con una píldora
   «DEMO» al lado, franja fina arriba de la página con «DEMO · datos de ejemplo» (color `sol` del diseño, texto oscuro,
   accesible), `manifest.webmanifest` con `name` «Control Demo» y `short_name` «Control Demo». La app real no cambia.
5. Ayuda (`btn-ayuda`) y textos de Inicio según los roles nuevos.

## Pieza: Módulos
nivel: normal
modelo: gemini-4-neon-high
archivos: equipos.js, inventario.js, vehiculos.js, reuniones.js, consultar.js, informes.js, detalle.js, cuadre.js, semanal.js
1. **Jefe:** quitar de la pantalla todos los botones y acciones **operativas** (misma lista «OPERA» de la pieza de
   reglas; si no coincide, gana lo que diga la regla) y dejar las de **aprobar/autorizar/rechazar/decidir**. Sus
   `acciones()` (menú «+») solo con lo que aprueba (o vacías). Sigue viendo todo: Consultar, Cuadre, Resumen, informes,
   historial. En la demo, la Jefe de prueba sigue con «Reiniciar los datos de prueba».
2. **Gerente:** `secciones()` = solo `resumen` (más «Lo mío»/«Compras» en Inventario si pidió algo, y lo que necesite para
   autorizar compras grandes el Gerente general). Resumen del mes simple: sin «Ver detalle», sin «Filtrar/Ver en
   Consultar», sin Cuadre, sin tablas; período fijo «Este mes» con «Mes anterior». Informe general sigue.
3. **Administrador:** como «solo ver» en todos los módulos (`ver`), sin botones de registrar ni aprobar.
4. Los demás roles no cambian.

## Pieza: Pruebas de pantalla
nivel: normal
archivos: pruebas/prueba.mjs, pruebas/mejoras.mjs, pruebas/navegacion.mjs, pruebas/fase-i.mjs, pruebas/camara.mjs, pruebas/roles-j.mjs, package.json
1. En las pruebas viejas, donde la **Jefe** hace algo operativo, hacer que lo haga **el rol que de verdad puede**
   (Conductor, Transporte, Bodega, Encargado de equipos, Compras…), sin cambiar lo que se comprueba. Donde la Jefe
   manejaba cuentas («Personas y permisos»), ahora el **Administrador**. Donde el Gerente usaba Consultar o detalle, quitar
   o pasar a la Jefe. Anotar `CAMBIO:` por archivo con cuántos y cuáles.
2. `pruebas/roles-j.mjs` nuevo (mismo arranque que `pruebas/fase-i.mjs`; la Jefe de prueba entra primero para cargar los
   datos). Capturas desde el número 143: Administrador (panel de cuentas, «Crear cuenta» con clave temporal mostrada una
   vez, módulos sin botones), Jefe (no hay «Reportar una novedad» ni «Registrar equipo nuevo»; sí aprueba), Gerente (solo
   Resumen del mes, sin Consultar), primera entrada con `debeCambiarClave` (no deja seguir hasta cambiar), marca DEMO
   visible (y oculta si `PERSONAS_PRUEBA = false`), axe sin fallas serias, 360 px oscuro sin desborde.
3. Agregar `node pruebas/roles-j.mjs` al script `pruebas` de `package.json`.

## Verificar
1. `npm run lint` → 0 errores.
2. `npm run reglas` con Java portátil (ver abajo) → todo pasa.
3. `node pruebas/prueba.mjs`, `navegacion.mjs`, `fase-i.mjs`, `roles-j.mjs` → todo pasa (con `CHROME`).
   `mejoras.mjs` y `camara.mjs` tienen fallas viejas de este PC (antivirus Kaspersky y Chrome sin cámara falsa): comparar
   con el código de antes, no deben aparecer fallas nuevas.

## Cómo correr las pruebas en este PC
- Chrome: `CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"` (el Chromium de Playwright no está).
- Java portátil: `C:\Users\upetrobras\dev\jdk-21.0.13.1+2-jre\bin`. Para las reglas, en Git Bash:
  `export PATH="/c/Users/upetrobras/dev/jdk-21.0.13.1+2-jre/bin:$PATH" JAVA_TOOL_OPTIONS="-Djdk.net.unixdomain.tmpdir=C:/Users/upetrobras/dev/tmp-java"; npm run reglas`
  (sin `JAVA_TOOL_OPTIONS` el emulador se cae con «Invalid argument: connect»). Con el código de antes: 373/0.

## No hacer
- No tocar `sw.js`, `comun.css`, `agente/`, `avisos/`, `buzon/`, `config.js`, `datos-demo.js` (salvo que la persona de
  prueba nueva lo necesite: entonces subir la versión y decirlo).
- Nunca guardar ni mostrar claves (solo la temporal, una vez, en la pantalla del Administrador).
- No dejar que nadie desde la app cree o cambie Administradores, Jefes o Gerentes.
- No hacer commit, no cambiar de rama, no subir nada (eso lo hace Claude al revisar).

## Después de la revisión (lo hace Claude, no Gemini)
1. Commit en `desarrollo`, PR a `main` y unir (Jeiler pidió que la demo quede al día). **Las reglas cambian:** antes de
   unir, publicar `firestore.rules` en el Firebase de la demo con
   `npx firebase deploy --only firestore:rules --project fir-app-control-d8494` (reglas y app van juntas).
2. Copiar a la app real (`C:\Users\upetrobras\proyectos\control-real`) los archivos cambiados, **conservando** lo propio
   de la real: `config.js`, `pruebasActivas()` = false en `firestore.rules`, textos «Control»/«Geocol Consultores»,
   `firebase.json`, `.firebaserc`, `CLAUDE.md`, `README.md`. La marca DEMO no debe salir en la real. Commit, push y
   `npx firebase deploy --only firestore:rules,hosting --project control-real-dac8c`. Abrir la real y comprobar.
3. Decirle a Jeiler cómo crear el **primer código de Administrador** a mano (Firestore > `codigosDireccion` > ID
   `ADN-XXXX-XXXX` en mayúsculas, `rol` = `admin`, `activo` = true, `por` = `consola`, `en` = fecha) y registrarse; y
   cómo poner en español el correo de invitación (Authentication > Plantillas > Verificación de correo).
4. Bitácora en `C:\Users\upetrobras\memoria-ia\bitacora.md` y `SIGUIENTE.md`.

## Acordado en el debate (Gemini, vuelta 1, conversación 93efdc3c)
Las decisiones de Jeiler no cambian. Lo acordado manda sobre lo de arriba si chocan.
- **P1 ACEPTO.** Función corta `esJefePrueba()` (`esPrueba() && rol() == 'jefe'`) para los `delete` y la carga de datos de
  ejemplo (`nube.sembrar`) que hoy usan `esJefe()`. La Jefe con cuenta propia pierde esas escrituras. En `reglas.mjs`
  distinguir Jefe de prueba (sembrar: sí) y Jefe con cuenta (operar: no).
- **H1 ACEPTO.** Las reglas de cuentas quedan estrictas: solo Administrador **con cuenta propia** (`esCuentaDe(['admin'])`),
  nunca uno de prueba (la clave de prueba es pública). En la DEMO, el Administrador **de prueba** ve el panel en **modo
  muestra**: lista de cuentas de ejemplo armada en memoria (inventadas, `@example.com`), «Crear cuenta» genera y muestra
  la clave temporal una vez **sin** crear nada en Firebase (Auth ni Firestore) y con aviso «Modo muestra: en la app real
  esto crea la cuenta y manda el correo.»; pausar/cambiar rol/mandar correo solo cambian la lista en memoria. Así se
  puede presentar sin abrir las reglas. Las reglas reales se prueban en `reglas.mjs`.
- **H2 ACEPTO.** `nube.usarCodigo`: incluir `'admin'` donde hoy dice `['gerente','jefe']` (borrar el código de dirección).
- **H3 ACEPTO todo.** (a) `debeCambiarClave` (y `ultimoIngreso`, `creadaPor`) en la `firma`/`armar()` de `nube.js` para
  que la pantalla se actualice. (b) Segunda instancia: `deleteApp` en `finally`; crear la cuenta en Auth **antes** que la
  invitación (si Auth falla, no queda invitación huérfana). (c) `cambiarClaveInicial` maneja `auth/requires-recent-login`
  con un mensaje claro («Por seguridad, sal y vuelve a entrar con la clave temporal; luego pon la tuya») en `explicar()`.
  (d) Reglas: permitir `claveTemporal` y `creadaPor` en `invitaciones`, y `debeCambiarClave`, `creadaPor` en el perfil que
  nace de la invitación, exigiendo `debeCambiarClave == (inv.claveTemporal == true)` para que nadie se lo salte. La vista
  nueva «Pon tu propia clave» pide mínimo **12** (el registro de siempre no se toca en esta fase).
  **Personas de prueba nunca cambian la clave** (es la pública): para mostrar y probar la vista en la demo, `app.js` la
  abre si `PERSONAS_PRUEBA !== false`, la persona es de prueba y `localStorage['demo.claveTemporal'] === '1'`; ahí
  «Guardar» solo valida y borra esa marca (no llama `updatePassword`).
- **H4 ACEPTO.** El Administrador lee todo lo que lee la Jefe: sumar `esAdmin()` a `veProveedores()`,
  `informesSemanales`, `buzon` (lectura) en reglas; y en `app.js` (`escucharTodo`, `puedeInformeGeneral`) y `semanal.js`.
- **H5 ACEPTO.** (a) Andrea Rincón va en la unidad existente `U_GER` («Gerencia y control»), no en «Dirección», para que
  salga en la lista de personas de ejemplo. (b) `manifest.webmanifest` entra a la lista de archivos que se conservan de la
  app real al copiar (paso 2 de «Después de la revisión»).
- Lo demás del debate salió recortado en el reporte; si una pieza ve otro hueco, lo anota como `CAMBIO:` o `PREGUNTA:`.
