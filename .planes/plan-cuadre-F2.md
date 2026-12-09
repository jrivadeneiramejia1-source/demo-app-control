# Tarea: Fase F2 — Herramienta de cuadre: la app revisa que sus cálculos cuadren (Inventario, Vehículos, Equipos) — demo-app-control

## Objetivo
Que «no se escape nada» aunque haya miles de registros: una herramienta interna **«Cuadre»** que revisa sola que los datos y los cálculos sean coherentes y muestra **«Todo cuadra»** o la **lista de lo que no cuadra**, cada caso con el registro para revisarlo. En Inventario, Vehículos y Equipos.

## Contexto
- Repo `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo`. Lee `CLAUDE.md`, `DESIGN.md`, `docs/indicadores.md`.
- Hecho en F1 (commit 61e5306): `consultar.js` (`window.Consultar`) con panel de filtros, totales, lista e historia; pestaña «Consultar» en los 3 módulos. Historia de un artículo = kardex (`inventario.js`).
- Datos: `inventario.js` (artículos con `cantidad`, `costo`, `bodega`; movimientos `tipo` 'entrada'/'salida', `motivo` 'traslado', cantidad inicial/ajustes; compras con estados), `vehiculos.js` (vehículos con `km`, salidas/entregas con km de salida/llegada, tanqueos, novedades, mantenimientos), `equipos.js` (equipos con `estado`, `asignadoA`; hojas = actas de entrega/devolución; `tareasEq`; bajas).
- Pruebas: `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (~15 min, en segundo plano) y `npx eslint .`.

## Pasos

### 1. Motor `cuadre.js` (`window.Cuadre`), separado de la pantalla
- Funciones puras que reciben los datos (listas) y devuelven `{ revisados: { articulos, movimientos, … }, problemas: [{ modulo, tipo, gravedad: 'alta'|'media'|'baja', titulo, detalle, id, abrir }] }`. Sin tocar el DOM, para poder probarlas con datos inventados.
- Rápidas con muchos datos: agrupar con `Map` una sola vez (nada de buscar dentro de bucles anidados). Meta: 20.000 movimientos en menos de 1 segundo.
- Números enteros para pesos y unidades; comparar cantidades con tolerancia 0 (son enteros).

**Inventario**
1. Cantidad de cada artículo ≠ saldo de su historia (cantidad inicial + entradas − salidas ± traslados ± ajustes). Detalle: «La app dice 12, la historia da 10 (diferencia −2)».
2. Saldo negativo en algún momento de la historia (salió más de lo que había ese día).
3. Traslado sin su pareja: una salida por traslado sin la entrada en la otra bodega (o con distinta cantidad), y al revés.
4. Compra marcada «recibida» sin su entrada en bodega (si los datos permiten relacionarlas; si no, omite y anótalo en el reporte).
5. Movimiento de un artículo que ya no existe, o con cantidad 0 o negativa, o sin fecha.
6. Valor: movimientos sin valor ni costo para calcularlo (no se pueden sumar en pesos).

**Vehículos**
1. Kilometraje fuera de orden: en un carro, una salida empieza con menos km que la llegada de la anterior, o la llegada tiene menos km que la salida.
2. Km actual del carro menor que el último km registrado.
3. Tanqueo repetido (mismo carro, mismo día, mismo valor y galones), tanqueo con galones o valor ≤ 0, o tanqueo de un carro que no existe.
4. Carro «en uso» hace más de 3 días sin entrega/llegada registrada.
5. Novedad sin carro o con costo negativo.

**Equipos**
1. Equipo «asignado» sin acta de entrega, o con acta pero sin firma (si el dato existe).
2. Equipo entregado a dos personas a la vez (dos entregas abiertas sin devolución).
3. Devolución sin entrega previa.
4. Estado del equipo distinto a lo que dice su última acta (dice «en bodega» pero tiene entrega abierta, o «asignado» pero su última acta es devolución).
5. Equipo de baja con entrega abierta.

### 2. Dónde se ve
- **En Consultar** (los 3 módulos), arriba de los totales: tarjeta «Cuadre» con «✓ Todo cuadra — revisé 20 artículos y 135 movimientos» o «⚠ 2 cosas no cuadran — ver». Tocar abre `#shDetalle` (o una hoja) con los problemas agrupados por tipo y gravedad; cada uno abre su registro o la historia en Consultar. Respeta los filtros de bodega/sede que puede ver la persona.
- **En el Resumen** de Jefe y Gerente (Panorama de la Jefe en Inventario; Resumen de Vehículos y Equipos): una línea pequeña «Cuadre: ✓ todo cuadra» o «⚠ 2 no cuadran» que lleva a lo mismo.
- Botón «Revisar otra vez» que vuelve a calcular. Mostrar cuánto tardó la revisión y la hora («Revisado a las 2:15 p. m. en 0,04 s»).
- «Descargar Excel» de los problemas.

### 3. Datos de ejemplo
- Corre el cuadre sobre los datos de ejemplo. Si sale algo que no cuadra por un **error de los datos de ejemplo** (no un caso puesto a propósito), corrígelo en `datos-demo.js`, sube `VERSION` a 31 y actualiza la versión en `pruebas/reglas.mjs` y los conteos de `pruebas/prueba.mjs`. Si es un caso a propósito (por ejemplo, una compra sin autorizar), déjalo. Anota en el reporte qué salió y qué hiciste.

### 4. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: dentro de la sección 22 (Consultar), subsección «Cuadre: la app revisa sus cuentas» (qué revisa en cada módulo y qué hacer si algo no cuadra). `docs/indicadores.md`: lista de revisiones. `SIGUIENTE.md`: 1–2 líneas.
- `pruebas/prueba.mjs`: sección «18. Cuadre» (capturas desde 107-):
  - Con los datos de ejemplo: la tarjeta aparece en Consultar de los 3 módulos con su resultado.
  - Con datos inventados en `page.evaluate` (llamando a `window.Cuadre` directamente): un caso por cada revisión, que se detecte, y un caso limpio que dé «Todo cuadra» (sin falsos avisos).
  - 20.000 movimientos inventados: termina en menos de 1 s y detecta los 3 errores que se metieron a propósito.
  - Tocar un problema abre su registro o historia; la línea «Cuadre» del Resumen lleva a Consultar.
  - Bodega solo ve los problemas de sus bodegas; Transporte de sede, solo su sede.
  - Sin errores de consola ni salidas a internet; 360 px y oscuro sin desbordes.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal.
- Cada revisión probada con un caso que falla y uno que no.

## No hacer
- No tocar `firestore.rules`, Workers, `personas.js`, `config.js`, `semanal.js`. Sin librerías nuevas ni llamadas a internet. Solo datos inventados.
- El cuadre **solo avisa**: no cambia ni corrige datos guardados por su cuenta.
- No tocar Reuniones. No cambiar permisos.
- No hacer commit, no cambiar de rama, no subir. Sube los `?v=` en `index.html` de lo que cambies.
- Español simple en todo texto visible.
