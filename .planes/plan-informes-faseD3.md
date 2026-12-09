# Tarea: Fase D3 — Informe semanal de cada coordinador (y TI) para la reunión del miércoles — demo-app-control

## Objetivo
Todos los coordinadores (los que tienen módulo y los que no) y TI deben **dar su informe** en la reunión del miércoles. Cada uno llena en la app un **informe semanal** (qué se hizo, qué falta, problemas, recomendaciones y temas para decidir). Se **guarda en Firebase**. El Gerente y la Jefe lo ven **dentro del informe general** y saben quién falta por enviarlo. Quien tiene módulo ve además sus cifras automáticas al lado.

## Quiénes (decisión de Jeiler)
- Llenan su informe: Coord. Compras (Mauricio Giraldo), Coord. Transporte (Wilson Muñoz), Coordinador SGI (Margaret Pulido), Coord. Licitaciones (Luisa Quintero), Coord. Gestión Humana (Osler Monroy), TI (Ángel Ortiz, Asistente TI; Fabián Barbosa, Auxiliar TI) y la Jefe (Carolina Castillo, que también coordina Seguimiento y Control). Bodega (Andrés Beltrán) también.
- Se marca con una **función/permiso extra nuevo** `informeSemanal` («Da informe en la reunión del miércoles»), siguiendo el sistema que ya existe en `personas.js` (`EXTRAS` o las «funciones sueltas» `FUNCIONES` con `porDefecto`) y su espejo en `firestore.rules` (`extras()`, `extrasPrueba()`, `fn`). Escoge el mecanismo que permita marcar a personas de cualquier rol (profesional, colaborador, coordcompras, carros, soporte, equipos, asistente, jefe). Las personas de prueba de la lista de arriba lo traen marcado; la Jefe lo puede poner o quitar en «Personas y permisos».
- Ven todos los informes semanales: la Jefe y los Gerentes. Cada autor ve y edita solo el suyo.

## Contexto
- Repo `C:\Users\upetrobras\demo control\demo-app-control`, rama `desarrollo`. Lee `CLAUDE.md`, `DESIGN.md`, `SEGURIDAD.md`, `docs/indicadores.md` y el plan `.planes/plan-informes-reunion.md`.
- Personas y permisos: `personas.js` (DE_PRUEBA, EXTRAS, FUNCIONES), `gente.js` (pantalla Personas y permisos, si aplica). Reglas: `firestore.rules`; pruebas de reglas: `pruebas/reglas.mjs` (tú NO puedes correrlas: necesitan el emulador; escríbelas bien y Claude las corre).
- Informe general: `app.js` (`construirInformeGeneral`, tarjeta de Inicio), `informes.js` (hoja `#shInforme`, chips de Áreas y Partes hechos en la fase D1).
- Semana de la reunión: `Informes.periodo('semana')` (miércoles a martes, hora de Colombia).
- Datos de ejemplo: `datos-demo.js` (VERSION 29). Mira cómo la Jefe recarga los datos de ejemplo y qué permiten las reglas para eso (colección `demo`, etc.).

## Pasos

### 1. Datos y reglas
- Colección nueva `informesSemanales/{id}` con `id = <semanaIni>_<clave del autor>` (un informe por persona por semana; la clave sale del correo, sin caracteres raros).
- Campos (con límites de tamaño en las reglas, `hasOnly` de claves, tipos): `autor` (correo), `nombre`, `cargo`, `area`, `semanaIni`, `semanaFin` (YYYY-MM-DD), `hecho`, `pendiente`, `problemas`, `recomendaciones`, `temas` (textos de hasta 2000 caracteres; pueden ir vacíos salvo `hecho` al enviar), `cifras` (lista de hasta 10 `{ t, v }` cortos que escribe la persona, opcional), `estado` ('borrador' | 'enviado'), `creado`, `actualizado` (timestamps del servidor), `enviado` (timestamp o null).
- Reglas: crear y cambiar solo el autor (`autor` = su correo) y solo si tiene `informeSemanal`; no puede cambiar `autor`, `semanaIni`, `creado`; leer: el autor, la Jefe y los Gerentes; borrar: el autor mientras esté en borrador, o la Jefe. Respeta cómo la Jefe carga los datos de ejemplo (si la carga de ejemplo escribe informes de otros, permítelo igual que en las demás colecciones de ejemplo).
- Escribe las pruebas en `pruebas/reglas.mjs` (permitidos y negados: autor con permiso crea/edita/envía; sin permiso no crea; otro coordinador no lee ni edita el ajeno; Gerente y Jefe leen todos; no se puede cambiar el autor; textos de más de 2000 caracteres se niegan; claves extra se niegan).
- Datos de ejemplo: sube `datos-demo.js` a VERSION 30 con 4 o 5 informes semanales de ejemplo para la semana de la reunión (enviados por Compras, Transporte, TI y SGI; Licitaciones y Gestión Humana sin enviar) y 2 de la semana anterior. Textos inventados y realistas. Actualiza la versión en `pruebas/reglas.mjs` y los conteos de `pruebas/prueba.mjs`.

### 2. Pantalla «Mi informe para la reunión» (coordinadores y TI)
- En Inicio, para quien tiene `informeSemanal`: tarjeta «Mi informe para la reunión del miércoles» con su estado («Sin empezar», «Borrador guardado», «Enviado el martes 8, 4:10 p. m.»).
- Formulario (hoja inferior o pantalla): semana (por defecto la de la reunión; puede ver semanas anteriores), campos de texto con ejemplos en el placeholder, «Cifras que quiero mostrar» (hasta 10 filas título/valor), botones «Guardar borrador» y «Enviar» (se puede volver a editar después de enviar; queda la hora de la última edición). Guarda automático del borrador en `sessionStorage` por si se cierra la app sin guardar.
- Si la persona tiene módulo con informe automático (Compras → Inventario/compras; Transporte → Vehículos; TI → Equipos; Bodega → Inventario; Jefe → todos), muestra arriba «Tus cifras de la semana» (las cifras clave de su informe automático de esa semana, solo lectura, usando las mismas funciones de la fase D1) y un botón «Ver mi informe completo».
- «Descargar PDF» y «Descargar Excel» de su propio informe (con sus cifras automáticas si las tiene).
- Historial: lista de sus informes de semanas anteriores.

### 3. En el informe general (Gerente y Jefe)
- Nueva área en los chips «Áreas» (fase D1): «Coordinadores». Trae, por cada informe **enviado** de esa semana: nombre, cargo, lo hecho, lo pendiente, problemas, recomendaciones, temas y cifras. Al final, «Temas para decidir» junta los temas de todos.
- Lista «Falta por enviar» con quienes tienen `informeSemanal` y no enviaron (los borradores no se muestran; solo dice «tiene borrador»).
- En el Excel, hoja «Coordinadores» (una fila por informe) y «Temas para decidir».
- En Inicio de la Jefe y los Gerentes: tarjeta o línea «Informes de coordinadores: 4 de 8 enviados» que abre la lista (tocar uno abre su informe para leer).

### 4. TI más completo
Revisa que el informe de Equipos (el que ven TI: soporte y encargado) muestre lo que TI reporta en la reunión: mantenimientos hechos en la semana, backups hechos y equipos sin backup reciente, actas entregadas/devueltas/por revisar, equipos en Recibidos, garantías que vencen en 90 días, equipos sin mantenimiento hace más de 6 meses, tareas de agenda hechas y atrasadas. Agrega lo que falte, con su explicación (como en la fase D1).

### 5. Guía, SIGUIENTE y pruebas
- `GUIA-DE-LA-APP.md`: subsección en la 21 «Informe semanal de los coordinadores» (quién lo llena, cómo se envía, dónde lo ven el Gerente y la Jefe) y mención en Personas y permisos del permiso nuevo. `SIGUIENTE.md`: avisar que hay que **pegar `firestore.rules` en Firebase** antes de unir a main.
- `pruebas/prueba.mjs`: sección «15. Informe de los coordinadores» (capturas con el siguiente número libre):
  - Margaret Pulido (SGI) ve la tarjeta, guarda borrador, envía; Milena Bermúdez (Profesional SGI, sin permiso) no ve la tarjeta.
  - Mauricio Giraldo (Coord. Compras) ve «Tus cifras de la semana».
  - Gerente: el informe general con área «Coordinadores» muestra los enviados y «Falta por enviar» con los nombres correctos; el Excel trae la hoja «Coordinadores».
  - La Jefe pone y quita el permiso `informeSemanal` a alguien y la tarjeta aparece/desaparece.
  - Sin errores de consola ni salidas a internet; 360 px y tema oscuro sin desbordes.

## Criterios de aceptación
- `npx eslint .` → 0 errores. `node pruebas/prueba.mjs` (con CHROME) → 0 mal.
- `pruebas/reglas.mjs` tiene las pruebas nuevas (Claude las corre).
- Capturas de: tarjeta en Inicio, formulario, informe general con Coordinadores y «Falta por enviar».

## No hacer
- No tocar Workers (`avisos/`, `buzon/`, `agente/`), `config.js`. No guardar claves. Solo datos inventados (nombres y cargos del organigrama sí).
- No quitar permisos que ya existen. No dejar que nadie lea el informe de otro salvo Jefe y Gerentes.
- No hacer commit, no cambiar de rama, no subir.
- Español simple en todo texto visible.
