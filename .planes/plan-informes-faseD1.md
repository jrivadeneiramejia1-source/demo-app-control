# Tarea: Informes — Fase D1 (cifras explicadas y bien calculadas + descarga por partes) — demo-app-control

## Objetivo
Los informes de la reunión del miércoles (fases A, B y C ya hechas) deben ser **más explicativos**, con **cifras clave revisadas y correctas**, y con una **descarga más flexible**: escoger qué áreas y qué partes del informe se ven, se imprimen (PDF) y se bajan en Excel.

## Contexto
- Repo: `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo` (ya estás en ella). PWA en JS sin compilación, Firebase.
- Lee primero `CLAUDE.md`, `DESIGN.md`, `.planes/plan-informes-reunion.md` (plan original de informes) y la sección 21 de `GUIA-DE-LA-APP.md`.
- Motor común: `informes.js` (`window.Informes`: `periodo`, `abrir`, `html`, `imprimir`, `excel`). La hoja `#shInforme` tiene chips de período y sede y los botones «Ver informe», «Descargar PDF», «Descargar Excel».
- Informe de cada área: `Vehiculos.informe` en `vehiculos.js`, el de `inventario.js` (alrededor de la línea 2730, función que arma `resumen`, `graficas`, etc.), `equipos.js` y `reuniones.js`.
- Informe general (Gerente y Jefe) en `app.js` (`construirInformeGeneral`, tarjeta «Informe para la reunión del miércoles» en Inicio), modo de varias secciones en `informes.js`.
- Pruebas: `pruebas/prueba.mjs` (Playwright). Se corre con `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (tarda ~15 min; córrela en segundo plano). Lint: `npx eslint .`.
- Hora de Colombia (America/Bogota). Datos de ejemplo: `datos-demo.js` VERSION 29 (no la cambies salvo que sea imprescindible; si la cambias, también `pruebas/reglas.mjs` y los conteos de `prueba.mjs`).

## Pasos

### 1. Revisar que cada cifra esté bien calculada (auditoría)
Para CADA indicador de los 4 informes (y del general):
- Comprueba la fórmula contra los datos y contra lo que muestra la pantalla «Resumen» del mismo módulo para el mismo período (por ejemplo «Este mes»): salidas de bodega del mes (valor y cantidad, sin traslados), compras del mes (mismos estados que `htmlResumen` de inventario: comprado, recibido, sin-autorizar; con `valorReal || valorAprox`), costo de carros del mes, novedades del mes, equipos asignados/en bodega/en Recibidos, actas del mes, reuniones hechas/programadas, asistentes.
- Separa claramente las **cifras del período** (lo que pasó entre fecha inicio y fin: salidas, km, compras…) de las **cifras «a hoy»** (foto del momento: equipos asignados, artículos agotados, documentos por vencer, valor en bodega). Las de «a hoy» NO llevan flecha ▲▼ de comparación (no tiene sentido compararlas con el período anterior si no hay foto de entonces) y su etiqueta dice «hoy» (por ejemplo «Artículos agotados (hoy)»).
- Revisa casos que pueden dar cifras raras: período sin datos (0 en vez de NaN o «undefined»), porcentajes con división por 0 (mostrar «—» y explicar «no hubo datos en el período anterior»), «uso de flota» (define bien: días-carro usados / días-carro disponibles del período, o la definición que ya tenga, pero que esté explicada y sea coherente), «0 asistentes registrados en actas» cuando no hay actas (decir «sin actas registradas» en vez de 0), equipos de baja fuera de la cifra, filtro de sede aplicado igual en todas las cifras, fechas en hora de Colombia (no UTC) para decidir si algo cae en el período.
- Corrige lo que esté mal. Escribe `docs/indicadores.md`: una tabla por área con cada indicador, qué significa en palabras simples, cómo se calcula (fuente y filtros), si es «del período» o «a hoy», y lo que corregiste (sección «Correcciones de la fase D1»).

### 2. Informes más explicativos
- Cada cifra clave lleva debajo una línea corta «qué significa» en español sencillo (por ejemplo «Uso de flota 35 %: de cada 100 días que los carros estaban disponibles, 35 estuvieron en una salida»). En pantalla y en el PDF. En la hoja «Resumen» del Excel, una columna «Qué significa».
- Cada área empieza con un párrafo «Lo más importante de la semana» (3 a 5 frases) que diga qué se movió, qué no se movió, qué falta y por qué importa, con números concretos y comparados con el período anterior cuando aplique (ej.: «Salieron 17 veces los carros, 5 más que la semana pasada; el DEF 456 tiene la técnico-mecánica vencida hace 5 días y no debería salir»).
- Cada gráfica lleva un título claro y una frase de lectura debajo («La mayor parte del consumo fue del proyecto X: $…, el 45 %»).
- Cada recomendación sigue llevando su «porqué» y además «quién» (el cargo que debería hacerlo) cuando se pueda deducir.
- Glosario corto al final del informe (o del área): solo los términos que aparecen (uso de flota, Recibidos, sin autorizar, bajo del mínimo, etc.).

### 3. Descarga por partes (más dinámica)
En la hoja del informe (`#shInforme`), además de período y sede:
- **Informe general (Inicio, Gerente y Jefe):** chips de selección múltiple «Áreas»: Vehículos, Inventario, Equipos, Reuniones (todas marcadas al abrir; no deja quitar la última: si intentan, aviso corto). «Ver informe», «Descargar PDF» y «Descargar Excel» incluyen solo las áreas marcadas; el índice, el resumen general y «Temas y acuerdos» se adaptan. El nombre del archivo dice las áreas si no son todas (ej. `Informe reunion 2026-12-09 Vehiculos e Inventario`).
- **Inventario:** chips «Qué incluir»: Bodega (existencias y movimientos), Compras, Pedidos de material (todas marcadas al abrir).
- **Todos los informes:** chips de selección múltiple «Partes»: Resumen y cifras, Gráficas, Alertas y recomendaciones, Detalle (anexo/tablas). Todas marcadas al abrir. En Excel, «Detalle» = hojas de detalle; «Resumen y cifras» = hoja «Resumen»; «Alertas y recomendaciones» = su hoja.
- Recordar la última selección en `sessionStorage` por tipo de informe (no `localStorage`).
- Accesible: chips con `aria-pressed`, grupo con `role="group"` y `aria-label`; que quepa a 360 px y en tema oscuro, siguiendo `DESIGN.md`.

### 4. Guía y SIGUIENTE
- Actualiza la sección 21 de `GUIA-DE-LA-APP.md`: cómo escoger áreas y partes, qué significan las cifras (remite a la explicación que sale en el propio informe), diferencia entre «del período» y «hoy».
- Agrega 2–4 líneas en `SIGUIENTE.md`.

### 5. Pruebas
En `pruebas/prueba.mjs` agrega la sección «13. Informes explicados y por partes» (capturas desde `83-`):
- Cada cifra clave del informe de Vehículos e Inventario tiene su línea «qué significa».
- Las cifras «hoy» no tienen flecha ▲▼.
- Coherencia: para el período «Este mes», salidas de bodega (valor), compras del mes (valor) y costo de carros del mes del informe = las mismas cifras de la pantalla Resumen del módulo.
- Período sin datos (fechas a escoger en 2020): ninguna cifra dice NaN, undefined, Infinity ni «null».
- Informe general con solo Vehículos marcado: el informe y el Excel traen solo esa área; no deja desmarcar la última área.
- Partes: quitar «Gráficas» y «Detalle» quita las gráficas del informe y las hojas de detalle del Excel.
- Inventario con solo «Compras»: no salen secciones de bodega.
- Sin errores de consola ni salidas a internet; a 360 px no se sale de la pantalla.

## Criterios de aceptación
- `npx eslint .` → 0 errores.
- `node pruebas/prueba.mjs` (con CHROME) → 0 mal (hoy hay 1094 bien; las fallas conocidas del entorno: ninguna en esta suite).
- `docs/indicadores.md` existe y explica todas las cifras.
- Capturas `83-` en adelante muestran: chips de áreas/partes, cifras con su explicación, informe general con una sola área.

## No hacer
- No tocar `firestore.rules`, los Workers (`avisos/`, `buzon/`, `agente/`), `personas.js` ni `config.js`.
- No agregar librerías ni llamadas a internet. No usar datos reales (solo inventados; nombres y cargos del organigrama ya están permitidos).
- No hacer commit, no cambiar de rama, no subir (eso lo hace Claude).
- No cambiar las pantallas «Resumen» de los módulos (eso es la fase D2), salvo arreglar una cifra mal calculada que compartan con el informe.
- Escribe en español simple en todo texto visible.
