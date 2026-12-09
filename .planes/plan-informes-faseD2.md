# Tarea: Fase D2 — Resúmenes más detallados con detalle al tocar (Inventario/compras, Vehículos, Equipos) — demo-app-control

## Objetivo
Los Gerentes y la Jefe ven sobre todo la pantalla «Resumen» de cada módulo. Debe ser **más detallada** y **se debe poder tocar** cualquier tarjeta de cifra o barra de gráfica para ver **el detalle** de lo que hay detrás (por ejemplo «Compras del mes por categoría › EPP» → la lista de esas compras), y desde ahí abrir cada registro.

## Contexto
- Repo: `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo`. Lee `CLAUDE.md`, `DESIGN.md`, `docs/indicadores.md` (hecho en la fase D1: definiciones de cada cifra; úsalas igual aquí para que pantalla e informe coincidan).
- Inventario: `inventario.js` → `htmlResumen()` (~línea 796, Gerente/compras/coordina/finanzas/ver) y `htmlPanorama()` (~línea 838, la Jefe). Ayudas `barras(filas, fmt)` y `agrupar(lista, clave, valor)` (~línea 764). Ya existen vistas de detalle de compra, artículo, movimiento y pedido de material (búscalas: `verArticulo`, la vista de una compra, etc.).
- Vehículos: `vehiculos.js` → `htmlResumen()` (~línea 578), `tarjetasSede()`, `costosDe(v, ini, fin)`, `data-accion="ver"` abre un carro.
- Equipos: `equipos.js` → `htmlResumen()` (~línea 363), `tarjetasSede()`, `data-accion="ver"` abre un equipo.
- Hoja inferior genérica: mira cómo `app.js` expone `abrirHoja`/`cerrarHoja` y cómo `informes.js` arma `#shInforme`.
- Pruebas: `pruebas/prueba.mjs` con `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (~15 min, en segundo plano). Lint `npx eslint .`.

## Pasos

### 1. Componente común «Detalle»
- Crea un helper compartido (por ejemplo `window.Detalle.abrir({ titulo, sub, columnas, filas, total, abrir(fila), excel: { archivo } })` en un archivo nuevo `detalle.js`, cargado en `index.html` antes de los módulos, y agrégalo a `eslint.config.js` si hace falta).
- Abre una hoja inferior con: título (ej. «Compras de este mes · EPP»), subtítulo (período, bodega/sede, cuántos registros y total), lista de tarjetas (cada una con lo principal: qué, quién, fecha, valor, estado, bodega/sede), el total abajo, botón «Descargar este detalle» (Excel con `window.Excel.descargar`) y «Cerrar». Tocar una tarjeta abre la vista de ese registro que ya existe en el módulo.
- Si la lista es larga (>50), muestra las primeras 50 y un botón «Ver más».
- Accesible: hoja con `role="dialog"`, foco al abrir y devuelto al cerrar, Escape cierra; tarjetas y barras son `<button>` con `aria-label` («Ver detalle: EPP, $1.234.000, 5 compras»). Cabe a 360 px y en tema oscuro.

### 2. Barras y tarjetas que se tocan
- Cambia `barras()` (y equivalentes en vehículos/equipos) para que cada fila sea un botón que abre el Detalle con los registros de ese grupo. Muestra también la cantidad de registros junto al valor («$1.234.000 · 5»).
- Cada tarjeta de cifra del Resumen (`resumen-grid .card`) es un botón que abre el Detalle de esa cifra (ej. «Salió de bodega este mes» → lista de salidas). Se nota que se puede tocar (flecha o ícono pequeño, cursor), siguiendo `DESIGN.md`.

### 3. Período en los resúmenes
- Chips de período arriba del Resumen: «Este mes» (por defecto), «Mes anterior», «Semana de la reunión» (usa `Informes.periodo`), «Últimos 3 meses». Todas las cifras y barras de esa pantalla usan ese período. Las cifras «a hoy» (valor en bodega, agotados, equipos asignados) se quedan como foto de hoy y lo dicen.

### 4. Inventario y compras (Gerente, Jefe, compras, coordina, finanzas)
Con los filtros de bodega que ya hay. Secciones (todas con barras tocables):
- Tarjetas: Valor en bodega (hoy), Comprado en el período, Entró a bodega en el período (entradas, sin traslados), Salió de bodega en el período (salidas, sin traslados), Pedidos de material pendientes.
- **Entradas por bodega** y **Salidas por bodega** (valor y cantidad). Traslados entre bodegas aparte («Traslados: de Riohacha a Guamal …»).
- Salidas por proyecto, por categoría, por persona que recibió, y los 5 artículos que más salen.
- Entradas por categoría y por proveedor.
- Compras por persona que las pidió, por categoría, por proveedor y por estado.
- Pedidos de material por estado y por persona.
- El Gerente (`htmlResumen`) y la Jefe (`htmlPanorama`) deben ver estas mismas secciones (la Jefe conserva arriba «Lo urgente»; el Gerente general conserva «Te toca a ti»). Evita duplicar código: arma las secciones en una función común.

### 5. Vehículos (Resumen)
- Tarjetas tocables: costo total del período (detalle por carro), novedades (lista), carros por estado (lista), documentos por vencer o vencidos (lista con fecha), salidas del período (lista).
- Barras tocables: km por carro, km por conductor, salidas por sede, tanqueos por carro (valor y galones si existen), novedades por tipo, costo por carro.

### 6. Equipos (Resumen)
- Tarjetas tocables: equipos (por estado), actas del período (entregas y devoluciones), actas por revisar, agenda pendiente/atrasada.
- Barras tocables: equipos por tipo, por sede, por estado, asignados por persona y por proyecto, garantías que vencen en 90 días, sin mantenimiento hace más de 6 meses.

### 7. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: en las secciones de Resumen de cada módulo, explica que todo se puede tocar para ver el detalle y descargarlo; nombra las secciones nuevas. Líneas en `SIGUIENTE.md`.
- `pruebas/prueba.mjs`: sección «14. Resúmenes con detalle» (capturas desde el siguiente número libre después de las de la sección 13):
  - Gerente en Inventario › Resumen: tocar la barra «EPP» de «Compras … por categoría» abre el Detalle con N compras y el total = valor de la barra; tocar una compra abre su vista.
  - Tarjeta «Salió de bodega» abre la lista de salidas; su suma = la cifra de la tarjeta. Igual con «Entró a bodega».
  - Cambiar período a «Mes anterior» cambia cifras y detalle de forma coherente.
  - Jefe (Panorama) ve las mismas secciones nuevas.
  - Vehículos y Equipos: una barra y una tarjeta abren su Detalle con conteo correcto.
  - «Descargar este detalle» baja un Excel con las filas del detalle.
  - Escape cierra y el foco vuelve; sin errores de consola ni salidas a internet; 360 px y tema oscuro sin desbordes.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal.
- Toda barra y tarjeta de cifra en los 3 Resúmenes abre su detalle, y la suma del detalle coincide con la cifra.

## No hacer
- No tocar `firestore.rules`, Workers, `personas.js`, `config.js`. Sin librerías nuevas ni llamadas a internet. Solo datos inventados.
- No cambiar permisos: quien hoy no ve un dato tampoco lo ve en el detalle (respeta filtros de sede/bodega y `veTodo`/`esMio`).
- No hacer commit, no cambiar de rama, no subir.
- Español simple en todo texto visible.
