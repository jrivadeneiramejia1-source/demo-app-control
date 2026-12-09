# Tarea: Fase F3 — Informe semanal: «Llenar con datos de la app» (opcional y editable) — demo-app-control

## Objetivo
En «Mi informe para la reunión» (`semanal.js`), el coordinador **escoge**: escribirlo él mismo (como hoy) **o** tocar **«Llenar con datos de la app»**. La app llena los cuadros (qué se hizo, qué falta, problemas, recomendaciones, temas y cifras) con lo de su área en esa semana, **con detalle por persona y alertas de lo que se sale de lo normal**, y él **puede corregir todo** antes de guardar o enviar. La app es para ahorrar tiempo.

## Contexto
- Repo `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo`. Lee `CLAUDE.md`, `DESIGN.md`, `docs/indicadores.md`.
- `semanal.js` (fase D3): formulario con `#semHecho`, `#semPendiente`, `#semProblemas`, `#semRecomendaciones`, `#semTemas`, cifras (`#semCifrasLista`, máx. 10), `leerCamposForm()`, `sincronizarLocal()` (lee la pantalla: **llámala después de `pintarHoja()`**, nunca antes), `pintarHoja()`, y «Tus cifras de la semana» por módulo (función que arma `st.auto` con `window.Inventario.informe`, `window.Vehiculos.informe`, `window.Equipos.informe`, `A().informeGeneral`).
- Los informes de cada módulo (fase D1) ya traen: `resumen` (frases «Lo más importante»), `cifras` (con `tipo` período/hoy y explicación), `alertas`, `recomendaciones` (con porqué y «Quién»), detalle. Úsalos; no recalcules distinto (mismas cifras que Resumen, Informe y Consultar).
- `cuadre.js` (`window.Cuadre`, fase F2): problemas de cuadre por módulo.
- Reglas de Firebase (ya publicadas, NO cambiarlas): cada texto ≤ 2000 caracteres; `cifras` ≤ 10 con `t` 1..60 y `v` 1..40 caracteres (texto).
- Pruebas: `CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node pruebas/prueba.mjs` (~15 min, en segundo plano) y `npx eslint .`.

## Pasos

### 1. Botón y comportamiento
- En el formulario, arriba de los cuadros, una caja «¿Cómo quieres llenarlo?» con dos opciones claras: «Lo escribo yo» (no hace nada, es lo de hoy) y **«Llenar con datos de la app»**.
- Si los cuadros ya tienen texto, antes de llenar pregunta: «Reemplazar lo que escribiste», «Agregar al final» o «Cancelar».
- Después de llenar: aviso «Listo: lo llenó la app con los datos del miércoles 2 al martes 8. Revísalo y corrige lo que quieras antes de enviar.» Los cuadros quedan editables. Botón «Volver a llenar» (con la misma pregunta). Se guarda en el borrador local como cualquier texto (llamar `pintarHoja()` y luego `sincronizarLocal()`).
- Si cambia la semana del informe, el llenado usa esa semana.
- Quien no tiene datos en la app (SGI, Licitaciones, Gestión Humana): no ve el botón; ve una línea «Tu área no tiene datos en la app: escribe tu informe.»
- Respetar los límites: cortar cada texto a 2000 caracteres terminando en una frase completa y «…»; máximo 10 cifras, `t` ≤ 60 y `v` ≤ 40.

### 2. Qué escribe la app (por área; frases cortas, en español sencillo, con viñetas «• »)
Siempre con números concretos, comparación con la semana anterior cuando aplique, y **nombres de personas y placas/seriales/artículos**. Usa lo que permita ver a esa persona (sede/bodega).
- **Transporte (Coord. Transporte):**
  - Qué se hizo: salidas y km (vs. semana anterior), tanqueos (galones y $), mantenimientos hechos, novedades cerradas; **por conductor**: salidas, km y novedades.
  - Qué falta: novedades abiertas (placa y conductor), carros en taller (cuántos días), SOAT/técnico-mecánica que vencen en ≤ 30 días o vencidos, reservas próximas.
  - Problemas: **conductores con 2 o más novedades en la semana** o con su carro con documentos vencidos, carros en uso > 3 días sin entrega, rendimiento de combustible raro, lo que no cuadre (`Cuadre`).
  - Recomendaciones: las del informe de Vehículos (con su porqué) más las que salen de lo anterior (renovar SOAT de tal placa, revisar tal carro, hablar con tal conductor).
  - Temas para decidir: carros en taller por mucho tiempo, gastos altos de la semana, carro que conviene dar de baja (si hay datos).
  - Cifras: salidas, km, costo total, novedades abiertas, documentos por vencer.
- **Bodega:**
  - Qué se hizo: entradas, salidas y traslados (unidades y $), pedidos de material entregados; quién recibió más material; proyectos que más consumieron.
  - Qué falta: pedidos en espera (cuántos días y de quién), artículos agotados y bajos del mínimo (nombres), conteo pendiente.
  - Problemas: agotados, pedidos con más de 2 días, lo que no cuadre.
  - Recomendaciones / temas: compras sugeridas para lo agotado o bajo.
- **Compras y Coordinación de compras:**
  - Qué se hizo: compras autorizadas, compradas y recibidas (cuántas y $), por persona que pidió y por categoría.
  - Qué falta: por autorizar, esperando al Gerente general, falta comprar, falta recibir (con nombres y $).
  - Problemas: compras sin autorización (quién la hizo), compras pagadas por encima de lo autorizado (% y quién), proveedores con retrasos si hay datos.
  - Temas: compras grandes que esperan decisión.
- **TI (Soporte y Encargado de equipos):**
  - Qué se hizo: actas de entrega y devolución (a quién), mantenimientos, backups, tareas hechas.
  - Qué falta: equipos en Recibidos, actas por revisar o con problema, tareas atrasadas, garantías que vencen en ≤ 90 días.
  - Problemas: equipos sin mantenimiento > 6 meses o sin backup reciente (serial y a quién están asignados), equipos con daño reportado, lo que no cuadre.
  - Recomendaciones / temas: bajas por aprobar, renovaciones.
- **Jefe:** un resumen de las 4 áreas (frases «Lo más importante» de cada una), alertas más graves (máx. 5) y temas para decidir de todas.
- Arma esto en una función pura por área (por ejemplo `Semanal.autoLlenar(persona, semIni)` que devuelve `{ hecho, pendiente, problemas, recomendaciones, temas, cifras }`), para poder probarla sin la pantalla.

### 3. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: en «Informe semanal de los coordinadores» explica las dos formas (escribirlo o llenarlo con la app y corregir). `SIGUIENTE.md`: 1 línea.
- `pruebas/prueba.mjs`: sección «19. Informe semanal automático» (capturas desde 111-):
  - Wilson Muñoz (Transporte): «Llenar con datos de la app» llena los 5 cuadros; «Qué se hizo» menciona salidas y km iguales a los del informe de Vehículos de esa semana y nombra al menos a un conductor; «Problemas» nombra la placa con documentos vencidos de los datos de ejemplo.
  - Con texto ya escrito: aparece la pregunta; «Agregar al final» conserva lo escrito y agrega; «Reemplazar» lo cambia; «Cancelar» no toca nada.
  - Después de llenar se puede editar un cuadro, guardar borrador y enviar (Firebase acepta: textos ≤ 2000 y cifras dentro de los límites).
  - Andrés Beltrán (Bodega), Mauricio Giraldo (Coord. Compras) y Ángel Ortiz (TI) obtienen texto de su área (cada uno menciona algo propio: artículo agotado / compra por autorizar / equipo en Recibidos).
  - Margaret Pulido (SGI) no ve el botón y ve la línea de «Tu área no tiene datos en la app».
  - Prueba directa de `Semanal.autoLlenar` con datos que generen textos muy largos: ningún texto pasa de 2000 caracteres y las cifras respetan 10 / 60 / 40.
  - Sin errores de consola ni salidas a internet; 360 px y oscuro sin desbordes.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal.
- El llenado es opcional, editable y nunca envía solo.

## No hacer
- No tocar `firestore.rules` (ya publicadas), Workers, `personas.js`, `config.js`. Sin librerías nuevas, sin IA externa ni llamadas a internet: el texto se arma con plantillas y los datos de la app. Solo datos inventados.
- No enviar el informe automáticamente ni cambiar el permiso `informeSemanal`.
- No tocar Reuniones (salvo leer lo que ya usa el informe de la Jefe).
- No hacer commit, no cambiar de rama, no subir. Sube los `?v=` en `index.html` de lo que cambies.
- Español simple en todo texto visible.
