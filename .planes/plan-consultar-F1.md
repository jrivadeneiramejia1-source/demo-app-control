# Tarea: Fase F1 — «Consultar»: filtrar por fechas y datos, totales calculados e historia de un elemento (Inventario, Vehículos, Equipos) — demo-app-control

## Objetivo
Llegar rápido a cualquier dato o problema: un apartado **«Consultar»** en Inventario, Vehículos y Equipos con un **panel de filtros** (al lado en computador; panel que se abre/cierra en teléfono), **fechas específicas** (un día, de tal día a tal día, accesos rápidos), **totales que calcula la app** (nadie suma a mano), la **lista** de lo que cumple el filtro (tocable, con Excel) y, si se filtra un solo artículo/carro/equipo, su **historia en línea de tiempo**. En los Resúmenes, agregar «Escoger fechas» y un botón «Filtrar» que lleva a Consultar con lo que se estaba viendo.

## Contexto
- Repo `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo`. Lee `CLAUDE.md`, `DESIGN.md`, `docs/indicadores.md` (definiciones: úsalas igual para que Consultar, Resumen e Informe den las mismas cifras).
- Piezas que ya existen y debes reutilizar:
  - `detalle.js` (`window.Detalle`): `barrasHtml`, tarjetas de cifra, `grafica` (chips «Tipo»/«Ver por»), hoja `#shDetalle` con lista compacta y «Descargar este detalle».
  - `informes.js` (`window.Informes`): `periodo(clave)` (semana de la reunión miércoles–martes, mes, etc.), `fechaCol()` (fecha en hora de Colombia).
  - Inventario: `inventario.js` — `SECCIONES` y `sec(...)` por permiso (línea ~22), `agruparConLista`, `enPerInv`, `bodegaMov`, `costoDe`, kardex de un artículo (`kardex(a)`), movimientos con `tipo` 'entrada'/'salida' y `motivo` 'traslado'.
  - Vehículos: `vehiculos.js` — secciones por rol (~línea 333), `enRango`, `costosDe`, salidas/entregas, tanqueos, novedades, mantenimientos, `pasaSede`.
  - Equipos: `equipos.js` — secciones (~línea 108), hojas (actas de entrega/devolución), `tareasEq` (mantenimiento/backup), `pasaSede`.
- Pruebas: `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (~15 min, en segundo plano) y `npx eslint .`.

## Pasos

### 1. Módulo común `consultar.js` (`window.Consultar`)
- Pinta una vista con: barra superior (título, resumen del filtro activo en una línea, botón «Filtros» que abre/cierra el panel en teléfono), panel de filtros, bloque de **Totales**, **Lista** y, si aplica, **Historia**.
- Cada módulo le pasa una configuración: `{ clave, registros(): [...], fecha(r), filtros: [{ k, t, tipo: 'chips'|'lista'|'buscar', opciones() }], totales(registros) => [{ t, cantidad, valor, nota }], fila(r) => { titulo, valor, sub, meta, estado, abrir }, historiaDe(idElemento), excel: { archivo, columnas } }`.
- **Fechas** (primer filtro siempre): chips Hoy, Ayer, Esta semana (lunes–domingo), Semana de la reunión (`Informes.periodo('semana')`), Este mes, Mes anterior, Últimos 3 meses, Todo; más «Un día» (un `<input type="date">`) y «Desde / Hasta» (dos `<input type="date">`). Mostrar siempre el rango elegido en palabras («Del martes 1 al miércoles 9 de diciembre de 2026»). Hora de Colombia (`Informes.fechaCol`).
- Los filtros se aplican al momento (sin botón «Aplicar»), con «Limpiar filtros» y un contador de filtros activos en el botón «Filtros (3)».
- **Totales**: tarjetas de cifra (reutiliza las de `detalle.js`), cada una tocable abre `#shDetalle` con sus registros. Cálculos con números enteros (pesos sin decimales) y sumando desde los registros filtrados, nunca desde lo pintado en pantalla.
- **Lista**: compacta (2 líneas, como el Detalle de E1), ordenada por fecha (más nuevo arriba, con opción «más viejo arriba»), de 50 en 50 con «Ver más», «Descargar Excel» con las filas filtradas y una fila final de totales.
- **Historia**: si el filtro de elemento (artículo/carro/equipo) tiene exactamente uno, mostrar una línea de tiempo (fecha, qué pasó, quién, cantidad/valor, saldo después si aplica) del rango elegido, con «Ver toda la historia» (sin límite de fechas).
- Recordar el último filtro por módulo en `sessionStorage`. Escritorio (≥ 900 px): panel fijo a la izquierda (~280 px) y resultados a la derecha. Teléfono: panel como hoja que se abre desde «Filtros». Accesible: grupos con `role="group"` y `aria-label`, chips `aria-pressed`, resultados con `aria-live="polite"`, foco correcto al abrir/cerrar el panel. 360 px y tema oscuro sin desbordes (`DESIGN.md`).
- Cárgalo en `index.html` antes de los módulos (con `?v=1`) y agrégalo a `eslint.config.js` si hace falta.

### 2. Inventario › Consultar
- Pestaña nueva «Consultar» (después de «Resumen») para: jefe, gerente, coordina, compra, finanzas, bodega (bodega solo sus bodegas visibles, como hoy) y ver. Respeta lo que cada uno puede ver.
- Registros: movimientos (entradas, salidas, traslados) y, con el filtro «Tipo › Compras», las compras.
- Filtros: Tipo [Todo | Entradas | Salidas | Traslados | Compras], Bodega, Proyecto, Categoría, Persona (quien recibió / quien pidió), Proveedor, Artículo (buscar por nombre o código).
- Totales: Entró (unidades y $), Salió (unidades y $), Trasladado (unidades y $), Todo (suma de los tres), Neto (entró − salió; los traslados entre bodegas no cambian el total de la empresa, pero sí el de cada bodega: si hay filtro de bodega, cuenta traslado que llega como + y que sale como −, y explícalo en la nota). Con Tipo › Compras: total comprado, por estado.
- Historia de un artículo: reutiliza el kardex (entradas, salidas, traslados, ajustes, con saldo).

### 3. Vehículos › Consultar
- Pestaña «Consultar» para quien ve Resumen (jefe, gerente, autoriza/Transporte con su sede o todas según `veSede`).
- Registros: salidas (con km), tanqueos, novedades, mantenimientos, reservas.
- Filtros: Tipo [Todo | Salidas | Tanqueos | Novedades | Mantenimientos | Reservas], Sede, Carro (placa), Conductor, Estado de la novedad (abierta/revisada).
- Totales: salidas y km, tanqueos (galones y $), novedades (cantidad y $), mantenimientos (cantidad y $), costo total (combustible + novedades + mantenimientos, igual que el Resumen).
- Historia de un carro: salidas, tanqueos, novedades, mantenimientos y cambios de conductor en orden, con el km de cada evento.

### 4. Equipos › Consultar
- Pestaña «Consultar» para quien ve Resumen (jefe, gerente) y TI (soporte, encargado) con su sede o todas.
- Registros: actas de entrega y devolución, mantenimientos, backups, tareas de agenda, bajas.
- Filtros: Tipo [Todo | Entregas | Devoluciones | Mantenimientos | Backups | Tareas | Bajas], Sede, Equipo (serial, tipo o marca), Persona, Proyecto, Tipo de equipo.
- Totales: entregas, devoluciones, mantenimientos, backups, tareas hechas/atrasadas, bajas (y $ de compra de los equipos involucrados cuando aplique).
- Historia de un equipo: compra, entregas y devoluciones (a quién), mantenimientos, backups, bajas.

### 5. En los Resúmenes (los 3 módulos)
- A los chips de período agrega «Escoger fechas» (desde/hasta) y «Un día».
- Botón «Filtrar» (ícono de filtro) junto a los chips: abre Consultar del mismo módulo con el mismo período y bodega/sede que se estaban viendo.
- Desde una barra o tarjeta del Detalle, un enlace «Ver en Consultar» que abre Consultar ya filtrado por ese grupo (ej. Compras › Categoría › EPP).

### 6. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: sección nueva «22. Consultar: filtros, fechas y totales» (cómo filtrar, fechas específicas, qué calcula cada total, la historia de un elemento) y mención en las secciones de cada módulo. `SIGUIENTE.md`: 2–3 líneas.
- `pruebas/prueba.mjs`: sección «17. Consultar» (capturas desde 103-):
  - Inventario (Gerente): Consultar existe; con «Este mes» los totales Entró y Salió coinciden con las tarjetas del Resumen del mismo mes; con Tipo Salidas + Proyecto «Proyecto Ruta Alta» el total = barra de ese proyecto en el Resumen.
  - «Desde/Hasta» con un solo día de un movimiento conocido muestra solo ese día; «Un día» igual.
  - Filtrar un solo artículo muestra su historia con saldo final = cantidad actual del artículo.
  - Totales con filtro de bodega cuentan traslados que llegan (+) y salen (−) y «Todo» = suma de las tres.
  - Vehículos: filtrar un carro muestra su historia; total de costo del mes = Resumen. Tanqueos de un carro en un rango = suma correcta.
  - Equipos: filtrar un equipo muestra su historia (entregas/devoluciones en orden); conteos por tipo correctos.
  - Botón «Filtrar» en el Resumen abre Consultar con el mismo período y bodega/sede.
  - «Descargar Excel» baja las filas filtradas + fila de totales.
  - Bodega (Andrés Beltrán) solo ve sus bodegas en Consultar; Transporte de sede ve solo su sede.
  - Escritorio: panel al lado; teléfono (390 px): panel se abre y se cierra con «Filtros»; 360 px y oscuro sin desbordes; sin errores de consola ni salidas a internet.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal.
- Mismas cifras que Resumen e Informe para el mismo período y filtro.

## No hacer
- No tocar `firestore.rules`, Workers, `personas.js`, `config.js`, `semanal.js`. Sin librerías nuevas ni llamadas a internet. Solo datos inventados.
- No cambiar permisos: nadie ve en Consultar algo que hoy no puede ver.
- No tocar Reuniones (queda para después).
- No hacer commit, no cambiar de rama, no subir. Sube los `?v=` en `index.html` de lo que cambies.
- Español simple en todo texto visible.
