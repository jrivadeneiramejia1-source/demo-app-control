# Tarea: Fase E1 — Resúmenes más cortos (gráficas unidas con botones) y Detalle más compacto — demo-app-control

## Objetivo
El Gerente y la Jefe tienen que deslizar mucho en los Resúmenes. Unir las gráficas por tema: **una gráfica por tema con botones (chips) para cambiar lo que se ve**, mostrando las 5 primeras barras y «Ver todos (n)». Y hacer **más compacta** la hoja de Detalle (`detalle.js`). Todo lo que hoy se toca y abre su detalle debe seguir funcionando igual (mismas cifras y sumas).

## Contexto
- Repo `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo` (ya estás en ella). Lee `CLAUDE.md`, `DESIGN.md`, `docs/indicadores.md`.
- Hecho en la fase D2 (commit b477d1a): `detalle.js` (`window.Detalle`: `barrasHtml`, tarjetas de cifra, hoja `#shDetalle`), Resúmenes en `inventario.js` (función común que usan `htmlResumen` y `htmlPanorama`, con `barrasMov`, `barrasSol`, `agruparConLista`), `vehiculos.js` `htmlResumen()`, `equipos.js` `htmlResumen()`.
- Hay cambios sin guardar de Claude en `semanal.js`, `demo.css`, `index.html` y `pruebas/prueba.mjs` (arreglo de «Ver mi informe completo» y del ancho del botón ×). **Consérvalos.**
- Pruebas: `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (~15 min, en segundo plano) y `npx eslint .`.

## Pasos

### 1. Componente de «gráfica con selector» en `detalle.js`
- Función común, por ejemplo `Detalle.grafica({ id, titulo, grupos: [{ k, t, opciones: [{ k, t, filas }] }], top: 5 })`:
  - Fila 1 opcional de chips «tipo» (ej. Salidas / Entradas / Traslados).
  - Fila 2 de chips «Ver por» (ej. Bodega / Proyecto / Categoría / Persona / Artículo).
  - Debajo, UNA lista de barras (las de `barrasHtml`, tocables, con su detalle) mostrando las primeras 5 y un botón «Ver todos (n)» que despliega el resto (y «Ver menos»).
  - Línea de lectura corta debajo («Proyecto Ruta Alta suma el 48 % de las salidas»).
- Cambiar de chip solo vuelve a pintar esa gráfica (no toda la pantalla) y no pierde el período ni la bodega/sede escogida. Recordar la selección de cada gráfica mientras la app esté abierta (variable en memoria o `sessionStorage`).
- Accesible: chips `aria-pressed` dentro de `role="group"` con `aria-label`; la lista actualizada anuncia el cambio con `aria-live="polite"`. Cabe a 360 px y en tema oscuro (`DESIGN.md`).

### 2. Inventario (Resumen del Gerente/compras y Panorama de la Jefe)
Dejar arriba igual: «Te toca a ti» (Gerente general), «Lo urgente» (Jefe), «Cómo van las compras», tarjetas por bodega, período y bodega, y las 5 tarjetas de cifra. Cambiar las ~14 gráficas por **3**:
- **Movimiento de bodega**: tipo [Salidas | Entradas | Traslados]; Ver por: Salidas → Bodega, Proyecto, Categoría, Persona que recibió, Artículo (unidades); Entradas → Bodega, Categoría, Proveedor; Traslados → Ruta (origen → destino), Artículo.
- **Compras**: Ver por [Persona que pidió | Categoría | Proveedor | Estado].
- **Pedidos de material**: Ver por [Estado | Persona].

### 3. Vehículos (Resumen)
Dejar las tarjetas de cifra y «Cómo está cada sede». Cambiar las gráficas por **2**:
- **Uso**: Ver por [Km por carro | Km por conductor | Salidas por sede].
- **Costos**: Ver por [Costo por carro | Tanqueos por carro | Novedades por tipo].
- Quitar la lista repetida «Costo de cada carro este mes» (es lo mismo que «Costo por carro»; su desglose novedades/mantenimientos/combustible pásalo al texto pequeño de cada barra o al detalle). Dejar «Carros para las próximas reuniones».

### 4. Equipos (Resumen)
Dejar las tarjetas de cifra y «Cómo está cada sede». Cambiar las gráficas por **2**:
- **Equipos por**: [Tipo | Sede | Estado | Persona asignada | Proyecto].
- **Atención**: [Garantías que vencen en 90 días | Sin mantenimiento > 6 meses | Sin verificar > 6 meses].

### 5. Detalle más compacto (`#shDetalle`)
- Arriba, una línea de resumen: «12 registros · Total $ 1.234.000» (además del subtítulo con período y bodega/sede).
- Cada registro en **2 líneas**: línea 1 = título (qué) a la izquierda y valor a la derecha; línea 2 = quién · fecha · estado · bodega/sede en texto pequeño (los estados pueden seguir como pastilla pequeña en la misma línea). Menos relleno, sin perder el área tocable de 44 px ni la flecha.
- Se mantiene: «Ver más» de 50 en 50, total abajo, «Descargar este detalle», Escape y foco.

### 6. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: actualizar las partes de Resumen (se escoge qué ver con los botones de cada gráfica; «Ver todos»). `SIGUIENTE.md`: 1-2 líneas.
- `pruebas/prueba.mjs`: adaptar la sección 14 a la nueva forma (la barra «EPP» ahora está en «Compras › Ver por Categoría»; «Salió/Entró a bodega» siguen siendo tarjetas) y agregar sección «16. Resúmenes compactos» (capturas desde 98-):
  - Inventario (Gerente) tiene exactamente 3 gráficas con selector; cambiar a Entradas › Proveedor cambia las barras y la suma de las barras = tarjeta «Entró a bodega».
  - «Ver todos (n)» muestra todas las barras y «Ver menos» vuelve a 5.
  - Cambiar un chip no cambia el período ni la bodega escogida.
  - Vehículos tiene 2 gráficas y ya no está «Costo de cada carro este mes»; Equipos tiene 2 gráficas.
  - La página de Resumen del Gerente en Inventario es al menos 40 % más corta que antes (mide `document.documentElement.scrollHeight` a 390 px de ancho antes/después o compara con un número fijo razonable que anotes).
  - Detalle: cada registro mide como máximo ~2 líneas de alto (por ejemplo, alto de tarjeta ≤ 76 px a 390 px) y sigue abriendo el registro.
  - Sin errores de consola ni salidas a internet; 360 px y oscuro sin desbordes.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal.
- Mismas cifras que antes (las pruebas de coherencia de la sección 14 siguen pasando).

## No hacer
- No tocar `firestore.rules`, Workers, `personas.js`, `config.js`, `semanal.js` (salvo que una prueba lo exija). Sin librerías nuevas ni llamadas a internet. Solo datos inventados.
- No cambiar permisos ni qué datos ve cada persona.
- No hacer commit, no cambiar de rama, no subir.
- Español simple en todo texto visible. Sube los `?v=` de los archivos que cambies en `index.html`.
