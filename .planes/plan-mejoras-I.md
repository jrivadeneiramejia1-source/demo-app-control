# Fase I — Barra de abajo según el módulo, Panorama, fechas más simples y listas sin letras encimadas

Fecha: 14-dic-2026. Pidió: Jeiler. Planeó: Claude. Ejecuta: Gemini. Rama: `desarrollo` (sobre las fases H y H2).

## Objetivo
1. **Teléfono:** hoy las pestañas de abajo (Inicio, Equipos, Inventario…) repiten lo que ya abre el menú de los tres
   puntos. Dentro de un módulo, la barra de abajo debe mostrar **las partes importantes de ese módulo** (cambia al
   cambiar de módulo); los módulos se cambian desde el menú de arriba.
2. **Panorama** en Inicio para quien ve todo (Jefe y Gerentes, también Consulta), como el tablero de la plantilla:
   cifras, «Necesita atención» clasificado por módulo y «Lo último que pasó».
3. **Consultar:** a la vista solo las fechas **Hoy, Semana de la reunión, Este mes y Desde / Hasta**; las demás en
   un desplegable pequeño «Otro periodo». «Un día» se quita (Desde / Hasta con el mismo día lo reemplaza).
4. **Listas donde se escribe y se despliega** (Consultar y las demás que usan la misma caja): ordenadas y cada opción
   en su propia fila, sin letras encimadas, por encima de todo (también de la barra fija de abajo de la hoja).

## Contexto
- Fases anteriores: `.planes/plan-navegacion-H.md` (menú lateral, `nav.js`, `#navLateral`, buscador, «+») y
  `.planes/plan-entrada-H2.md`. Cada módulo expone `secciones()`, `seccion()`, `irSeccion(k)`, `acciones()`,
  `buscar(q)`, `resumen` y `tareas` en `window.<Modulo>`; `window.App.irA(vista, seccion)`.
- Pestañas actuales: `<nav class="tabs" id="tabs">` en `index.html` con `.tab[data-vista]`. Chips de secciones:
  `#eqSecciones`, `#invSecciones`, `#vehSecciones`, `#reuSecciones` (ya ocultos en PC ≥ 1024 px).
- Fechas de Consultar: `PERIODOS` en `consultar.js` (claves `hoy, ayer, semanaCal, semana, mes, mesAnt, tres, todo,
  dia, fechas`); el estado se guarda en `sessionStorage` con el prefijo `consultar.v1.`.
- Caja que se escribe y se despliega: `.cons-combo-caja`, `.cons-combo-flecha`, `.cons-opciones`, `.cons-sug` en
  `consultar.js` y `demo.css`. En la captura `capturas/121-consultar-flecha-360px-oscuro.png` se ve el problema:
  la lista abierta de «Carro (placa)» queda debajo de la barra fija «Limpiar filtros / Ver resultados» y las opciones
  largas se montan una sobre otra.
- Reglas: `CLAUDE.md` y `DESIGN.md` (azul mar, Nunito, 44 px de toque, sin `confirm/alert`, sin `transition: all`,
  todo en español, «reducir movimiento»). Datos solo inventados.

## Acordado en el debate con Gemini (vuelta 1)
- P1 ACEPTO: las cifras del Panorama **no** usan `data-filtro` (el oyente global de `app.js` lo intercepta); usan
  `data-pan-mod` / `data-pan-sec` con su propio clic que llama `App.irA(mod, sec)`. Mismas clases visuales de `UI.cifra`.
- P2 ACEPTO: `#barraMod` lleva `class="tabs"` (así `fondoInerte()` la vuelve inerte con hojas abiertas); en `app.js`
  cambiar `document.querySelector('.tabs')` por `$('tabs')`; `nav.css` oculta `#barraMod` en ≥ 1024 px y `mostrar()`
  la oculta fuera de la app.
- H1 ACEPTO (causa real de las letras encimadas): `.cons-opciones .cons-sug { flex: 0 0 auto; height: auto; }`, el
  combo abierto con `z-index` por encima de `.cons-panel-pie` (sticky), y abrir hacia arriba o `scrollIntoView` cuando
  esté cerca del fondo del panel.
- H2 ACEPTO: los títulos de grupo se muestran solo donde la opción traiga `grupo`; `opcionesDe` en `consultar.js` lo
  conserva. La pieza «Fechas y listas» puede tocar `vehiculos.js` (carros: `grupo` = sede), `inventario.js` (artículos:
  `grupo` = bodega) y `equipos.js` (equipos: `grupo` = tipo o sede) **solo** para agregar `grupo` a las opciones que
  esos módulos le pasan a Consultar. Nada más en esos archivos.
- H3 ACEPTO: `comun.css` no se toca; `.filtro-desp-lista` (una opción por fila) se sobrescribe en `demo.css` y
  `comun.js` agrega `title` a esos botones. En `selectDesp` solo se ajusta el ancho y la elipsis del `<select>` cerrado.
- H4 ACEPTO: el Panorama usa los estados reales de Equipos (`Equipos.resumen()`: asignados, recibidos, actas por revisar,
  tareas atrasadas), no inventa «en mantenimiento» ni «entregas sin acta». Para listas lee `App.S.datos`. La etiqueta
  «Solo el martes 9 de diciembre de 2026» la arma `consultar.js` (no `informes.js`); `fijar()` convierte `dia` en `fechas`.

## Contrato entre piezas
- `window.<Modulo>.importantes()` **no existe**: las partes «importantes» de un módulo son las **3 primeras** de
  `secciones()` (ese orden ya pone primero «Lo que me toca» / «Lo mío» / «Panorama»).
- Pieza «Barra»: dueña de `index.html`, `app.js`, `nav.js` y el archivo nuevo `nav.css`. Agrega en `index.html`
  `<link rel="stylesheet" href="nav.css?v=1">` (después de `caribe.css`), `<link rel="stylesheet" href="panorama.css?v=1">`
  y `<script src="panorama.js?v=1"></script>` (antes de `app.js`), y en Inicio un contenedor
  `<div id="inicioPanorama" hidden></div>` justo después de `#sumInicio`. En `pintarInicio()` llama
  `window.Panorama && window.Panorama.pintar($('inicioPanorama'))` (el panorama decide si se muestra).
  Las reglas CSS nuevas de la barra van en `nav.css` (no en `demo.css`).
- Pieza «Panorama»: dueña de los archivos nuevos `panorama.js` y `panorama.css`. Expone
  `window.Panorama = Object.freeze({ pintar(contenedor) })`. Lee `window.App` (`S.persona`, `S.datos`, `irA`,
  `cop`, `fechaCorta`, `hace` si existe, `puedeVer` vía `S.persona.permisos`) y los módulos.
- Pieza «Fechas y listas»: dueña de `consultar.js`, `comun.js` y `demo.css`.
- Pieza «Pruebas»: dueña de `pruebas/prueba.mjs`, `pruebas/mejoras.mjs`, `pruebas/navegacion.mjs`,
  `pruebas/camara.mjs` y el archivo nuevo `pruebas/fase-i.mjs` (+ `package.json` para agregarlo).

## Pieza: Barra de abajo según el módulo
nivel: normal
modelo: gemini-4-neon-high
archivos: index.html, app.js, nav.js, nav.css
Solo por debajo de 1024 px (en PC no cambia nada):
1. **En Inicio:** la barra de abajo queda como hoy (Inicio + los módulos que la persona puede ver).
2. **Dentro de un módulo:** la barra muestra `#barraMod` en lugar de `#tabs`: primero **«Inicio»** (ícono `inicio`,
   vuelve a Inicio), luego las **3 primeras secciones** del módulo (con su ícono si hay uno adecuado en `iconos.js`;
   si no, el ícono del módulo) y al final **«Más»** (ícono `opciones`) si el módulo tiene más de 3 secciones.
   Cada botón: `<button class="tab" data-mod="vehiculos" data-sec="carros">`, `aria-current="page"` en la sección
   actual, y en «Lo que me toca» / «Lo mío» la misma insignia de pendientes del menú. Nombres largos se acortan con
   puntos suspensivos en una sola línea (el nombre completo en `aria-label`/`title`).
3. **«Más»** abre una hoja que sube desde abajo (`#shMasMod`, mismo estilo de las otras hojas) con: las secciones
   restantes del módulo (una por fila, con su número si lo tiene) y, debajo, «Ir a otro módulo» con los otros módulos
   que la persona puede ver (y «Inicio»). Escape y tocar fuera la cierran; el foco vuelve a «Más».
4. **Los chips de secciones** (`.chips.secciones`) se ocultan también en el teléfono (la barra los reemplaza),
   **pero siguen en el DOM** y se siguen pintando igual (las pruebas y la lógica los usan). El botón de tres puntos y
   el menú lateral siguen como están.
5. `#tabs` y `#barraMod` nunca se ven a la vez. Al cambiar de persona, de módulo o de sección, la barra se rearma
   (desde `Nav.repintar()`). La barra respeta `env(safe-area-inset-bottom)` y no tapa el contenido (mismo alto que hoy).
6. Integrar el Panorama según el contrato (contenedor, `<link>`, `<script>` y la llamada en `pintarInicio`).

## Pieza: Panorama (Inicio de Jefe y Gerentes)
nivel: normal
modelo: gemini-4-neon-high
archivos: panorama.js, panorama.css
Se muestra **solo** a quien ve todo: rol `jefe`, rol `gerente` (con o sin el extra `general`) y rol `consulta`.
A los demás, `pintar()` deja el contenedor `hidden` y vacío. Solo usa los módulos que la persona puede ver.
Estructura (como el tablero de la plantilla, con el diseño de `DESIGN.md`):
1. Título de sección «Panorama» y una línea gris «Todo lo de la empresa en una pantalla».
2. **Cifras** (tarjetas de color con franja, como `UI.cifra`; cada una se toca y lleva a su parte con `App.irA`):
   Inventario: agotados, bajos del mínimo, compras por autorizar. Vehículos: disponibles, en uso, documentos vencidos
   o por vencer. Equipos: los estados reales de `Equipos.resumen()` (ver H4). Reuniones: próximas en 7 días.
   Si una cifra no se puede calcular con seguridad con los datos que hay, no se muestra (nada inventado).
3. **«Necesita atención»**, clasificado por módulo (un bloque por módulo con su ícono, como «LOW STOCK / OUT OF STOCK /
   PURCHASE ORDERS» de la plantilla): hasta 5 elementos por grupo, cada uno con nombre, una línea de detalle y su
   píldora de estado; «Ver todos (N)» lleva a la sección del módulo. Grupos: artículos agotados y bajos; compras por
   autorizar o por comprar; carros con documentos vencidos o por vencer y novedades sin revisar; equipos pendientes
   (actas por revisar, tareas atrasadas); reuniones próximas sin carro o sin logística.
4. **«Lo último que pasó»**: los 10 registros más recientes entre movimientos de bodega, compras, entregas y
   devoluciones de equipos, novedades, tanqueos, salidas y llegadas de carros: qué, quién y hace cuánto, con un ícono
   por tipo. Al tocar uno lleva al módulo.
5. En PC: cifras en una fila de 4, «Necesita atención» y «Lo último» en dos columnas. En teléfono: una columna.
   Sin desborde a 360 px, claro y oscuro, foco visible y 44 px. Los números en monoespaciada.
6. Usar las funciones que ya exponen los módulos (`resumen`, `tareas`) cuando sirvan; si hay que leer
   `App.S.datos`, respetar los mismos estados que usa cada módulo (por ejemplo, «agotado» = cantidad ≤ 0;
   «bajo» = cantidad ≤ mínimo). Escapar todo texto con la misma función `esH` de los demás archivos.

## Pieza: Fechas y listas desplegables
nivel: normal
archivos: consultar.js, comun.js, demo.css, vehiculos.js, inventario.js, equipos.js
1. **Fechas en Consultar:** a la vista, como chips: **Hoy, Semana de la reunión, Este mes, Desde / Hasta**.
   Debajo o al lado, un desplegable pequeño «Otro periodo» (`selectDesp` o `<select>` con su etiqueta visible) con:
   Ayer, Esta semana, Mes anterior, Últimos 3 meses y Todo. Si se escoge uno de esos, ningún chip queda marcado y el
   desplegable muestra el escogido. «Un día» desaparece: un estado guardado con `dia` (en `sessionStorage`) se convierte
   en `fechas` con desde = hasta = ese día. **Desde / Hasta con el mismo día** debe funcionar y el texto de abajo dice
   «Solo el martes 9 de diciembre de 2026». El periodo por defecto no cambia.
2. **Cajas que se escriben y se despliegan** (`.cons-combo-caja` y las opciones `.cons-opciones`):
   - Cada opción en **su propia fila**, alto automático (`height: auto`, `line-height: 1.35`, sin alto fijo heredado de
     los chips), texto que baja de línea sin montarse sobre la siguiente, separación de 2 px y fondo sólido.
   - Opciones **ordenadas** alfabéticamente (sin tildes, números en orden natural). Si las opciones tienen un grupo
     natural (sede, bodega o categoría), mostrar un pequeño título de grupo (no se puede escoger) y ordenar dentro.
   - La lista abierta queda **por encima** de todo lo de la hoja, también de la barra fija de abajo
     («Limpiar filtros / Ver resultados»): `z-index` mayor y, si no cabe abajo, se abre hacia arriba o la hoja se
     desplaza para mostrarla completa. Alto máximo con desplazamiento interno.
   - Teclado: flechas arriba/abajo recorren, Enter escoge, Escape cierra sin cerrar la hoja.
3. Revisar en `comun.js` (`filtroDesp`, `selectDesp`) que los desplegables normales tampoco encimen texto largo
   (una opción por fila, texto que corta con puntos suspensivos y el nombre completo en `title`).

## Pieza: Pruebas
nivel: normal
archivos: pruebas/prueba.mjs, pruebas/mejoras.mjs, pruebas/navegacion.mjs, pruebas/camara.mjs, pruebas/fase-i.mjs, package.json
1. En el teléfono los chips y, dentro de un módulo, `#tabs` quedan ocultos pero en el DOM. En las pruebas viejas,
   cambiar **solo los clics** a esos elementos (`page.click('#invSecciones [data-sec=...]')`, `.tab[data-vista=...]`,
   etc.) por un ayudante `tocar(page, selector)` que hace `document.querySelector(sel).click()` dentro de la página
   (funciona aunque esté oculto). Lo que comprueban las pruebas no cambia. Anotar `CAMBIO:` por archivo con cuántos.
2. Las pruebas que revisen las fechas de Consultar (chips «Ayer», «Un día», etc.) se adaptan al desplegable
   «Otro periodo» sin quitar lo que comprueban.
3. `pruebas/fase-i.mjs` nuevo (mismo arranque que `pruebas/navegacion.mjs`; la Jefe entra primero para cargar los
   datos). Capturas desde el número 138:
   - 412 px: en Inicio se ven las pestañas de módulos; al entrar a Vehículos la barra muestra Inicio + 3 secciones +
     Más y **no** muestra Equipos/Inventario; «Más» abre `#shMasMod` con el resto y «Ir a otro módulo»; Escape cierra.
   - 412 px: los chips de secciones no se ven; tocar una sección de la barra cambia la vista y su `aria-current`.
   - Jefe y Gerente: `#inicioPanorama` visible con cifras, «Necesita atención» con grupos y «Lo último que pasó»;
     tocar una cifra lleva a su módulo. Conductor y Colaborador: `#inicioPanorama` oculto.
   - Consultar: solo 4 chips de fecha y «Otro periodo»; Desde = Hasta el mismo día filtra solo ese día.
   - Caja «Carro (placa)» abierta a 360 px oscuro: ninguna opción se monta sobre otra (los rectángulos no se cruzan) y
     la lista queda por encima de la barra fija (`elementFromPoint` en la última opción visible devuelve la opción).
   - axe-core sin fallas serias en Inicio con Panorama, en la barra con `#shMasMod` abierta y en Consultar.
4. Agregar `node pruebas/fase-i.mjs` al final del script `pruebas` de `package.json`.

## Verificar
1. `npm run lint` → 0 errores.
2. `npm run pruebas` → todo pasa (con `CHROME` si falta el Chromium de Playwright). En este PC `reglas` no corre (sin
   Java) y `mejoras.mjs`/`camara.mjs` tienen fallas viejas de cámara y antivirus: comparar con lo de antes.

## No hacer
- No tocar `firestore.rules`, `personas.js`, `datos-demo.js`, `nube.js`, `sw.js`, `comun.css`, `agente/`, `avisos/`, `buzon/`.
- No cambiar nada en PC salvo el Panorama y las fechas/listas. No quitar chips ni pestañas del DOM.
- No mostrar a nadie algo que hoy no ve. Nada de datos inventados en el Panorama que no salgan de la base.
- No hacer commit, no cambiar de rama, no subir nada.

## Revisión de Claude (después de Gemini)
- Las 4 piezas quedaron hechas; la de pruebas se pasó de tiempo esperando sus propias pruebas y el verificador no tuvo
  permiso de correr comandos: Claude corrió todo.
- Panorama sin cifras propias (repetían «Lo pendiente» y en una captura salieron números distintos por el momento en
  que se tomaron): quedan «Necesita atención» clasificado por módulo y «Lo último que pasó».
- Teléfono (< 560 px): solo iniciales de la persona, sin el botón de tema (está en «Más») ni «Datos de prueba» dentro
  de la app, y logo de 34 px: antes el botón de buscar quedaba encima del logo y «Control» salía cortado (`nav.css`).
- «Correos de ejemplo» de Reuniones solo se ven si hay personas de prueba (`PERSONAS_PRUEBA !== false`), para la app real.
- Se subió `?v=` de los 6 archivos que Gemini cambió sin subirlo (para que el teléfono no use la copia vieja).
- Resultado: lint 0; `fase-i.mjs` 30/0; `navegacion.mjs` 28/0; `prueba.mjs` 1227/0. `mejoras.mjs` y `camara.mjs`
  con las mismas fallas que el código de antes (cámara y antivirus del PC). `reglas` sin correr (sin Java; no cambiaron).
