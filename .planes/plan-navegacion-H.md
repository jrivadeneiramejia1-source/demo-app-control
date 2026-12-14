# Fase H — Navegación en un solo lugar (menú lateral, buscador y «+»)

Fecha: 14-dic-2026. Planeó: Claude. Ejecuta: Gemini. Rama: `desarrollo` (no tocar `main`).

## Objetivo
Que llegar a cualquier cosa de la app sea fácil y esté siempre en el mismo sitio, como en la plantilla
«Stackwise» de Lovable que Jeiler mostró, pero con el diseño propio (`DESIGN.md`) y con los roles de la app:
- **PC (1024 px o más):** menú fijo a la izquierda con un grupo por módulo y sus partes adentro. Desaparecen
  las pestañas de abajo y la fila de chips de secciones (el menú las reemplaza). Las hojas salen desde la derecha.
- **Teléfono (menos de 1024 px):** las pestañas de abajo se quedan **igual**. Arriba a la izquierda, un botón
  de tres puntos (ícono `opciones`) abre el **mismo menú** como cajón desde la izquierda. Las hojas siguen subiendo desde abajo.
- **Arriba, siempre:** buscador global (Ctrl+K) y botón «+» con lo que esa persona puede crear.
- **Roles:** cada persona ve solo los módulos, partes y acciones que puede usar. **No se inventa permiso nuevo:**
  todo sale de lo que ya decide cada módulo (`puedeVer`, `secciones()`, las condiciones de cada botón).
  Por eso **no cambia `firestore.rules`** ni los Workers.

## Lo que se tomó de la plantilla (y lo que no)
Se toma: menú lateral por grupos que se pliegan; el mismo menú como cajón en el teléfono; buscador que encuentra
páginas, acciones y datos; botón «+» con acciones; detalle en panel a la derecha en PC; filtros detrás de un botón
«Filtros» en el teléfono; ocultar (no bloquear) lo que el rol no usa.
No se toma: sus colores verdes, su letra, su página de inicio comercial, su tabla genérica ni «AI insights».

## Contexto
- App sin compilar: HTML + CSS + JS sueltos. Archivos: `index.html`, `app.js` (vistas, pestañas, persona, avisos;
  expone `window.App`), un archivo por módulo (`equipos.js`, `inventario.js`, `vehiculos.js`, `reuniones.js`;
  cada uno expone `window.Equipos`, etc., congelados con `Object.freeze`), `comun.css` (copiado de Equipos:
  **no tocar**), `demo.css` (estilos propios), `caribe.css`, `iconos.js` (Phosphor), `sw.js` (caché sin internet).
- Cada módulo ya tiene una función interna `secciones()` que devuelve `[[clave, nombre], ...]` según el rol, una
  variable `seccion` y un manejador de clic en su fila de chips (`#eqSecciones`, `#invSecciones`, `#vehSecciones`,
  `#reuSecciones`). `inventario.js` ya tiene `irA(s)`.
- Íconos disponibles en `iconos.js`: `opciones` (tres puntos), `buscar`, `mas`, `filtro`, `info`, `llave`,
  `persona`, `temaSol`, `temaLuna`, `temaAuto`, `salir`, `inicio`, `equipos`, `caja`, `carro`, `reunion`, `x`,
  `flecha`, `atras`, `campana`. No dibujar íconos a mano; si falta uno, usar uno de esta lista.
- Reglas del repo: `CLAUDE.md` y `DESIGN.md` (azul mar, Nunito, 44 px de toque mínimo, sin `confirm()`/`alert()`,
  sin `transition: all`, sin librerías de internet, todo en español, voz activa, «reducir movimiento» apaga animaciones).

## Contrato entre piezas (todas lo cumplen igual)

### A. Lo que agrega cada módulo a su `window.<Modulo>` (sin quitar nada de lo que ya expone)
- `secciones()` → `[[clave, nombre], ...]` exactamente las que hoy salen como chips para la persona actual.
- `seccion()` → la clave de la sección actual.
- `irSeccion(k)` → si `k` está en `secciones()`, hace **lo mismo que el clic en el chip** (limpia buscador y filtros
  igual que hoy) y repinta con `A().pintarTodo()`; devuelve `true`. Si no está, no hace nada y devuelve `false`.
  El manejador de clic de los chips debe pasar a llamar a `irSeccion(b.dataset.sec)` para que no haya dos caminos.
- `acciones()` → lista de `{ k, n, ico, hacer }` con lo que la persona puede **crear o hacer de primeras** en ese
  módulo, con las **mismas condiciones** con que hoy se ve cada botón. `hacer()` llama a la misma función que el botón
  de hoy (no duplicar formularios). Mínimo:
  - Equipos: «Entregar», «Recibir», «Registrar equipo nuevo», «Descargar Excel» (cada una solo si su botón se ve hoy).
  - Inventario: «Pedir material», «Pedir una compra» / «Hacer una compra» (el mismo texto que hoy decide `btnPedirCompraTxt`).
  - Vehículos: las acciones de crear que ya existen para ese rol (por ejemplo novedad, tanqueo, salida, llegada,
    pedir un carro); solo las que hoy tiene un botón para esa persona.
  - Reuniones: las que ya existen para ese rol (por ejemplo, registrar una reunión) y «Descargar Excel».
- `buscar(q)` → hasta 8 resultados `{ titulo, sub, ico, abrir }` de **lo que esa persona ya puede ver en la lista**
  (misma sede, mismo «solo mi carro», mismo «solo lo mío» de quien solo pide). Sin tildes y sin mayúsculas.
  `abrir()` lleva al módulo y abre la hoja de detalle / hoja de vida que ya existe (si no hay hoja, va a la sección
  y deja el texto en el buscador de esa sección). Qué buscar:
  - Equipos: código, serial, tipo y quién lo tiene → hoja de vida del equipo.
  - Inventario: artículo (nombre, código, categoría, bodega) → hoja del artículo; compras y pedidos por su número o artículo.
  - Vehículos: placa y conductor → hoja de vida del carro.
  - Reuniones: título, comunidad y lugar → detalle de la reunión.
- Los cuatro se agregan **dentro del mismo `Object.freeze({...})`** que ya existe al final de cada archivo.

### B. Lo que hace la app (piezas «Armazón» y «Buscador y +»)
- `nav.js` (archivo nuevo) arma el menú, el cajón, el buscador y el menú «+» leyendo `window.App` y los cuatro módulos.
  Si un módulo no trae una función (por ejemplo, durante una prueba), se salta sin romper.
- `window.App` agrega `irA(vista, seccion?)`: va al módulo y, si viene `seccion`, llama a `<Modulo>.irSeccion(seccion)`.
- Elementos del DOM (los nombres son fijos; las pruebas los usan):
  - `#btnMenu` en el encabezado, a la izquierda de la marca, `aria-label="Menú"`, `aria-controls="navLateral"`,
    `aria-expanded`, ícono `opciones`. Visible solo por debajo de 1024 px.
  - `<nav id="navLateral" aria-label="Menú principal">` con:
    - Grupo **Inicio** (un solo ítem).
    - Un grupo por módulo que la persona puede ver: `<details class="nav-grupo" data-mod="equipos">` con
      `<summary>` (ícono, nombre y la misma insignia de pendientes que la pestaña) y adentro
      `<button class="nav-item" data-mod="equipos" data-sec="actas">Actas</button>` por cada sección.
      Un módulo sin permiso **no aparece** (no con candado). El ítem actual lleva `aria-current="page"`.
      Al tocar el nombre de un grupo se abre/cierra; lo abierto se recuerda en `localStorage` (`cp_nav`).
      El grupo del módulo actual siempre queda abierto.
    - Grupo **Más**, al final: «Ayuda» (abre la ayuda del módulo actual, la misma de `btn-ayuda`),
      «Personas y permisos» (solo si hoy se ve `#ajustesGente`), «Cambiar de persona» (abre `#shPersona`),
      el tema (claro / oscuro / automático, con el mismo guardado `cp_tema` que `#btnTema`) y «Salir».
  - `#navFondo`: fondo oscuro detrás del cajón en el teléfono.
  - `#btnBuscar` en el encabezado: en PC parece un campo («Buscar… Ctrl K»); en teléfono es solo el ícono `buscar`.
  - Hoja `#shBuscar` con campo `#qGlobal` (`role="combobox"`, lista `role="listbox"`, opciones `role="option"`).
    Sin texto muestra «Ir a» (secciones del menú) y «Acciones». Con texto filtra eso y suma los `buscar(q)` de cada
    módulo, agrupados por módulo. Flechas arriba/abajo, Enter abre, Escape cierra. Ctrl+K (o Cmd+K) y la tecla «/»
    (fuera de un campo) la abren. En teléfono ocupa toda la pantalla.
  - `#btnNuevo` en el encabezado, `aria-label="Nuevo"`, ícono `mas`: abre `#menuNuevo` con las `acciones()` de
    todos los módulos permitidos, agrupadas por módulo. Si la persona no tiene ninguna, el botón no se ve.
- Comportamiento por tamaño:
  - **≥ 1024 px:** `#navLateral` fijo a la izquierda (ancho 264 px, fondo azul mar oscuro como el encabezado,
    texto claro; en tema oscuro, `noche-sup`). El contenido se corre a la derecha. `#tabs` oculto. Las filas
    `.chips.secciones` ocultas. `#btnMenu` oculto. Los botones sueltos de abajo de cada vista (`#btnNuevoEq`,
    `#btnExcelEq`, `#btnExcelReu`) se ocultan porque ya están en «+».
    Las hojas (`.backdrop .sheet`, menos `.confirm`) salen **desde la derecha**, alto completo, ancho
    `min(520px, 100%)`; `.sheet-detalle`, `#shInforme` y `#shSemanal` `min(760px, 100%)`.
  - **< 1024 px:** todo como hoy (pestañas abajo, chips, hojas que suben). Además `#btnMenu` abre `#navLateral`
    como cajón desde la izquierda (ancho `min(320px, 86vw)`), con foco adentro, Escape o tocar `#navFondo` lo
    cierran y el foco vuelve a `#btnMenu`. Al escoger un ítem se cierra.
  - En **≤ 400 px**, `#btnTema` sale del encabezado (el tema queda en «Más» del menú) para que quepan
    menú, marca, buscar, «+», campana y persona sin desbordar a 360 px.
- Dirección: al cambiar de módulo o sección se escribe `#/modulo/seccion` con `history.replaceState`
  (no se crean pasos de «atrás»). Al cargar, si la dirección trae un módulo y sección que la persona puede ver, entra ahí.
  Debe convivir con lo que ya hace `alCambiarSesion` con la vista pedida (no romper los enlaces de los avisos).
- Al cambiar de persona (botón de persona) el menú, el «+» y el buscador se rearman con lo de la nueva persona.
- Accesibilidad: foco visible, todo con teclado, `aria-expanded` al día, 44 px de toque, «reducir movimiento»
  quita la animación del cajón y de las hojas laterales. Contraste AA en el menú oscuro.

## Acordado en el debate con Gemini (vuelta 1)
- P1 ACEPTO: **no tocar `sw.js`** (a propósito no guarda los JS/CSS de la app, solo `lib/codigos/`).
- P2 ACEPTO: el tema de «Más» **reusa `#btnTema`** (dispara su clic o la función de `comun.js`), no escribe `cp_tema`
  por su lado; el texto del ítem se actualiza al cambiar el tema desde cualquiera de los dos.
- H1 ACEPTO: `irSeccion(k)` debe funcionar **aunque el módulo no se haya pintado nunca**: inicializa lo mismo que el
  primer `pintar()` (`rolPintado` y valores por defecto de sede/bodega) antes de fijar la sección, para que el primer
  `pintar()` no la pise. `App.irA(vista, sec)` cambia la vista y llama a `irSeccion` con un solo pintado.
- H2 ACEPTO: fuera de la app (`vEntrada`, `vCarga`, `vCuenta`, `vConfig`) se ocultan `#navLateral`, `#btnMenu`,
  `#btnBuscar` y `#btnNuevo` y no hay corrimiento de 264 px: `mostrar(cual)` pone/quita `body.en-app` y `hidden`.
- H3 ACEPTO: «Personas y permisos» en «Más» se decide con `p.real && p.rol === 'jefe'` (no leyendo `#ajustesGente`);
  «Ayuda» se oculta en Inicio. Exponer `abrirAyuda` y `abrirPersona` en `window.App`.
- H4 ACEPTO: (a) en `app.js` llamar `window.Nav && window.Nav.repintar()` (no `Nav` suelto, por el lint);
  (b) `fondoInerte()` de `comun.js` también pone `inert` a `#navLateral` mientras hay una hoja abierta;
  (c) `descargarExcel(b)` de Equipos y Reuniones no debe fallar sin botón (`if (b) b.disabled = ...`);
  (d) las pruebas a **1120 px** de `prueba.mjs` (bloques `f1` ~línea 5009 y `f2` ~línea 5382) también tocan `.tab`
  y `#*Secciones`: se adaptan igual que la de 1280 px; y el hash se lee en **un solo lugar** que entiende
  `#modulo` (avisos, como hoy) y `#/modulo/seccion` (nuevo), usado por `alCambiarSesion` y `abrirDesdeAviso`.
- Q1 (sobre «Lo que me toca» / «Lo mío»): va como **primer ítem** de su grupo, con su número de pendientes al lado,
  igual que el chip de hoy.

## Pieza: Armazón (menú lateral, cajón y hojas a la derecha)
nivel: normal
modelo: gemini-4-neon-high
archivos: index.html, nav.js, app.js, demo.css, comun.js
1. Crear `nav.js` (IIFE con `'use strict'`, como los demás) con el menú lateral, el cajón, el grupo «Más» y la
   dirección `#/modulo/seccion` según el contrato B. Cargarlo en `index.html` después de los módulos y antes de `app.js`
   **o** hacer que `app.js` lo llame al terminar de arrancar (lo que menos cambie). Subir `?v=` de los archivos tocados.
2. `index.html`: agregar `#btnMenu`, `#btnBuscar`, `#btnNuevo` en el encabezado, `#navLateral` y `#navFondo`,
   la hoja `#shBuscar` vacía y el contenedor de `#menuNuevo` (los llena la pieza «Buscador y +» desde `nav.js`;
   en esta pieza basta con que existan y abran/cierren).
3. `app.js`: exponer `irA(vista, seccion)` en `window.App`; avisar a `nav.js` cuando cambian la persona, la vista,
   la sección o las insignias (por ejemplo, una función `window.Nav && Nav.repintar()` llamada desde `pintarTodo`,
   `pintarPersona`, `irA` y `pintarInsignias`). Que Escape cierre primero el cajón si está abierto.
4. `demo.css`: estilos del menú, del cajón y de las hojas laterales con los puntos de quiebre del contrato.
   Respetar `DESIGN.md`. Respaldo antes de cada propiedad moderna (`dvh`, `color-mix`).
5. `comun.js`: solo el cambio de `fondoInerte()` (H4 b) y, si hace falta, exponer el cambio de tema (P2). Nada más.
6. **Buscador y «+»** (en `nav.js`, misma pieza para no partir el archivo): llenar `#shBuscar` y `#menuNuevo`
   con el contrato B usando `secciones()`, `acciones()` y `buscar(q)` de cada módulo.

## Pieza: Equipos
nivel: normal
archivos: equipos.js
Agregar `secciones`, `seccion`, `irSeccion`, `acciones` y `buscar` según el contrato A. El clic de `#eqSecciones`
pasa a usar `irSeccion`. `irSeccion` cumple H1. `descargarExcel(b)` no falla sin botón (H4 c). No cambiar textos ni comportamiento de lo que ya existe.

## Pieza: Inventario
nivel: normal
archivos: inventario.js
Igual que Equipos para Inventario. Ojo con quien solo pide (`perm() === 'pide'`): `buscar` solo devuelve lo suyo
y, en artículos, «Hay» / «No hay» sin cantidades ni costos, igual que la lista. Reusar `irA` que ya existe. `irSeccion` cumple H1 (incluye los valores por defecto de bodega/sede).

## Pieza: Vehículos y Reuniones
nivel: normal
archivos: vehiculos.js, reuniones.js
Igual que Equipos para los dos. En Vehículos respetar sede, `miCarroSolo()` y `soloVer()` exactamente como la lista. `irSeccion` cumple H1 en los dos. `descargarExcel(b)` de Reuniones no falla sin botón (H4 c).

## Pieza: Pruebas
nivel: normal
archivos: pruebas/navegacion.mjs, package.json, pruebas/prueba.mjs
1. Crear `pruebas/navegacion.mjs` con el mismo arranque de `pruebas/prueba.mjs` (servidor local y Firebase falso
   de `pruebas/firebase-*.js`). Probar, con capturas en `capturas/` (numeración desde 122):
   - Jefe a 1366 px: menú lateral visible con Inicio + 4 módulos + Más; sin `#tabs` ni chips visibles; tocar
     `#navLateral [data-mod="inventario"][data-sec="compras"]` muestra Compras y deja `#/inventario/compras` en la dirección.
   - Conductor a 1366 px: solo ve Inicio y Vehículos (con «Mi carro»); el «+» solo trae lo de su carro.
   - Quien solo pide material: Inventario con «Lo mío», sin «Movimientos» ni «Proveedores»; buscar «botas» devuelve
     el artículo sin cantidad.
   - Teléfono 412 px: `#tabs` visible, `#btnMenu` abre el cajón, Escape lo cierra y el foco vuelve a `#btnMenu`.
   - 360 px en tema oscuro: el encabezado no desborda (`scrollWidth <= innerWidth + 1`).
   - Ctrl+K abre `#shBuscar`; escribir una placa de ejemplo y Enter abre la hoja de vida de ese carro.
   - Una hoja (por ejemplo «Pedir material») a 1366 px sale pegada a la derecha (`right` = ancho de la ventana).
   - axe-core sin fallas serias en el menú abierto y en `#shBuscar` (como ya hacen las otras pruebas).
2. Agregar `node pruebas/navegacion.mjs` al final del script `pruebas` de `package.json`.
3. En `pruebas/prueba.mjs`, **solo** donde la ventana es de 1024 px o más y se toca un chip de sección o una
   pestaña (la línea ~230 a 1280 px y los bloques `f1` y `f2` a 1120 px, ver H4 d), cambiar el clic por
   `#navLateral [data-mod="..."][data-sec="..."]`. No cambiar ninguna otra prueba ni lo que comprueban.
   Anotar con `CAMBIO:` cada línea cambiada.

## Verificar
1. `npm run lint` → 0 errores.
2. `npm run pruebas` → todo pasa (si falta el Chromium de Playwright: `CHROME=/opt/pw-browsers/chromium` o la ruta que diga el error).
3. Las capturas nuevas (122 en adelante) se ven bien en PC, teléfono y oscuro.

## No hacer
- No tocar `sw.js`, `firestore.rules`, `agente/`, `avisos/`, `buzon/`, `comun.css`, `datos-demo.js` ni `personas.js`.
- No quitar las pestañas de abajo ni los chips en el teléfono. No quitar botones del DOM (solo ocultarlos en PC).
- No crear permisos nuevos ni mostrar algo que hoy esa persona no ve.
- No usar librerías, fuentes ni íconos de internet. No `confirm()`, `alert()` ni `prompt()`.
- No hacer commit, no cambiar de rama, no subir nada.

## Revisión de Claude (después de Gemini)
- «Descargar Excel» salió del menú «+» (el «+» es solo para crear o hacer); en PC los botones `#btnExcelEq` y
  `#btnExcelReu` vuelven a verse en su vista. Solo `#btnNuevoEq` queda oculto en PC (está en el «+»).
- Arreglado en `app.js`: la ruta `#/modulo/seccion` ya no pasa de una persona a otra al cambiar de persona (cada rol
  empieza en su primera parte, como antes). Los enlaces de avisos (`#modulo`) siguen igual.
- `pruebas/navegacion.mjs`: quien solo pide entra después de la Jefe (ella carga los datos) y su sección es `hacer`.
- Resultado: lint 0 errores; `prueba.mjs` 1210/0; `navegacion.mjs` 28/0; workers 124/0, agente 59/0, buzón 21/0,
  push 39/0. `mejoras.mjs` y `camara.mjs` fallan igual en el código de antes (antivirus Kaspersky que inyecta un script
  y Chrome sin cámara falsa en este PC): no son de esta fase. `reglas` no corrió (sin Java en este PC; no cambiaron).
