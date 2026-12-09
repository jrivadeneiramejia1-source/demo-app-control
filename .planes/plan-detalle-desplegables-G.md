# Tarea: Fase G — En los informes, «Ver detalle» de cada barra (en vez de repetir la tabla) y listas desplegables donde hay muchos botones — demo-app-control

## Objetivo
1. En los informes, debajo de cada gráfica dice «Ver datos en tabla» y muestra **lo mismo que la gráfica** (concepto y valor). Debe mostrar **el detalle de lo que hay detrás de cada barra**: por ejemplo «Carros por estado › Disponible» → cuáles carros; «Salidas por día de la semana › Jueves (3)» → cuáles salidas, quién y a qué hora. **Reducido**: se escoge en una **lista desplegable** qué barra ver y sale una lista corta de esos registros.
2. Donde hoy hay **muchos botones seguidos** que alargan la pantalla, usar **listas desplegables**. Regla: un grupo con **5 opciones o más** → desplegable; con 4 o menos → botones. Los filtros de **Consultar se quedan como están** (a Jeiler le gustan así).
Aplicar en **Vehículos, Inventario y Equipos** (Reuniones queda para después; no tocarlo).

## Contexto
- Repo `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo` (ya estás en ella). Lee `CLAUDE.md`, `DESIGN.md`, `docs/indicadores.md`.
- `informes.js`: `svgBarras(g)` (~línea 318) arma la gráfica SVG y `tablaAlt` (~línea 341) es el `<details>` «Ver datos en tabla». Cada gráfica es `{ titulo, tipo: 'barras', formato, lectura, datos: [{ t, n, tono }] }`.
- Gráficas de cada informe: `vehiculos.js` (~línea 2360: «Salidas por día de la semana», «Carros por estado actual (hoy)», salidas por sede, km por conductor…), `inventario.js` (~línea 2780: valor por bodega/categoría, compras por categoría, consumo por proyecto…), `equipos.js` (función del informe). El informe general (`app.js`, `construirInformeGeneral`) reutiliza esas gráficas.
- Desplegable que ya existe: `UI.filtroDesp({ etiqueta, aria, ops, actual, attrs })` en `comun.js` (~línea 291); úsalo o sigue su mismo estilo.
- Componentes con grupos de botones: `informes.js` (hoja `#shInforme`: Período con 6 opciones, Sede, Áreas, Partes, Qué incluir), `detalle.js` (`Detalle.grafica`: «Tipo» y «Ver por»), los Resúmenes de los 3 módulos (chips de período: Este mes, Mes anterior, Semana de la reunión, Últimos 3 meses, Escoger fechas, Un día; chips de bodega/sede), y las listas de cada módulo.
- Pruebas: `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (~15 min; córrela en segundo plano) y `npx eslint .`.

## Pasos

### 1. «Ver detalle» en las gráficas del informe
- En cada dato de gráfica agrega `items` (los registros que forman esa barra) y en la gráfica una función `fila(item) => { titulo, sub, valor }` (texto corto, 1–2 líneas: por ejemplo salida → «DEF 456 · Hernán Brito», «jue 3 dic, 7:40 a. m. · 82 km»; carro → «ABC 123 Toyota Hilux», «Bogotá · Oscar Farfán»; movimiento → «Guantes de vaqueta», «20 pares · Recibió Natalia Herrera · 6 dic», «$ 252.000»; equipo → «DEMO-0001 Portátil Lenovo», «Jorge Ibarra · Proyecto Costa Norte»).
- Agrégalo a **todas** las gráficas de barras de los informes de Vehículos, Inventario y Equipos (y por lo tanto del informe general en esas áreas), usando los mismos registros con que se calculó cada barra (que el conteo/suma de la lista = valor de la barra).
- Cambia «Ver datos en tabla» por **«Ver detalle»** cuando la gráfica tiene `items`:
  - Al abrirlo: un desplegable «Ver: [Jueves (3) ▾]» con cada barra y su valor (la primera con datos escogida), y debajo una lista compacta (máx. 10 filas) de los registros de esa barra, con «Ver todos (n)» / «Ver menos». Una línea de total («3 salidas · 245 km»).
  - Un enlace «Ver en Consultar» que cierra el informe y abre Consultar del módulo con el período del informe y el filtro de ese grupo cuando se pueda (Consultar y su apertura filtrada ya existen desde la fase F1; si un grupo no tiene filtro equivalente, abre Consultar solo con el período).
  - Las filas NO abren otras hojas encima del informe (para no tapar ventanas).
  - Si la gráfica no tiene `items` (dato calculado sin registros), deja la tabla pequeña como hoy.
- Impresión/PDF: el «Ver detalle» no se imprime (la gráfica y su lectura sí). Si en «Partes» está marcado «Detalle (anexo y tablas)», al final del área imprime un anexo compacto con, por cada gráfica, sus grupos y hasta 10 registros por grupo («y 5 más»).
- Accesible: el `<select>` con `<label>`, la lista con `aria-live="polite"`; el SVG sigue con su `aria-label` con todos los valores.

### 2. Desplegables donde hay 5 opciones o más (Vehículos, Inventario, Equipos y componentes comunes)
- Revisa **todos** los grupos de botones de esos módulos y de `informes.js`, `detalle.js` y los Resúmenes. Si tienen 5 opciones o más, cámbialos a desplegable (mismo estilo de `UI.filtroDesp`, con su etiqueta visible y la opción elegida a la vista). Con 4 o menos, déjalos como botones.
  - Ejemplos esperados: Período del informe (6) → desplegable; Período de los Resúmenes (6) → desplegable («Escoger fechas» y «Un día» siguen mostrando sus campos de fecha al escogerlos); «Ver por» de las gráficas del Resumen con 5 opciones (Movimiento de bodega › Salidas; Equipos por) → desplegable; Sede/Bodega con 4 (Todas + 3) → botones.
- **No cambiar**: los filtros de Consultar (`consultar.js`), las pestañas de cada módulo y los grupos de 4 o menos.
- Cambiar de opción hace exactamente lo mismo que el botón de antes (mismo período, mismas cifras, mismo `sessionStorage`).
- Anota en el reporte la lista de grupos que cambiaste (dónde y cuántas opciones tenían).

### 3. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: en la sección 21 (informes) explica «Ver detalle»; menciona los desplegables donde corresponda. `SIGUIENTE.md`: 1–2 líneas.
- Adapta las pruebas existentes que hacían clic en chips que ahora son desplegables (usa `selectOption`). Agrega la sección «20. Detalle en informes y desplegables» en `pruebas/prueba.mjs` (capturas desde 115-):
  - Informe de Vehículos (Jefe): «Salidas por día de la semana» tiene «Ver detalle»; escoger un día con salidas muestra solo salidas de ese día y su número = valor de la barra; «Carros por estado (hoy) › Disponible» lista los carros disponibles (placas correctas) y «En taller» lista el PQR 678.
  - Informe de Inventario: una gráfica de consumo/compras por categoría o proyecto: la suma de la lista = valor de la barra; «Ver todos (n)» y «Ver menos».
  - Informe de Equipos: una gráfica por estado o tipo lista los seriales correctos.
  - «Ver en Consultar» cierra el informe y abre Consultar con el período del informe (y el filtro del grupo cuando aplica), sin quedar tapado (`elementFromPoint`).
  - Ya no aparece el texto «Ver datos en tabla» en gráficas que tienen detalle.
  - PDF (modo impresión): sin «Ver detalle»; con Parte «Detalle» marcada aparece el anexo compacto.
  - El período del informe y el de los Resúmenes son desplegables (`select`) y al cambiarlos las cifras cambian igual que antes; Sede/Bodega con 4 opciones siguen siendo botones; los filtros de Consultar no cambiaron.
  - Sin errores de consola ni salidas a internet; 360 px y tema oscuro sin desbordes.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal (hoy hay 1190 bien).
- Mismas cifras que antes; cada lista de detalle suma lo mismo que su barra.

## No hacer
- No tocar `firestore.rules`, Workers (`avisos/`, `buzon/`, `agente/`), `personas.js`, `config.js`, `consultar.js` (salvo lo mínimo para abrir Consultar filtrado desde el informe), ni Reuniones.
- Sin librerías nuevas ni llamadas a internet. Solo datos inventados.
- No hacer commit, no cambiar de rama, no subir. Sube los `?v=` en `index.html` de los archivos que cambies.
- Español simple en todo texto visible.
