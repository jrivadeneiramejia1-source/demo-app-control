# Lo que sigue en `demo-app-control`

## Ya está en `main` (publicado en GitHub Pages)
- **Fases A y S (Permisos, invitaciones y seguridad):** personas y permisos solo de la Jefe, niveles por módulo y por persona, invitaciones por Excel, correo confirmado, acceso con Google y reglas de Firebase probadas en el emulador (`npm run reglas`).
- **Fase B (Inventario a fondo):** las 3 bodegas (Riohacha, Guamal y Bogotá), Panorama de la Jefe, compras con varias líneas y cotizaciones, monto del Gerente general con autorización en dos pasos, kárdex y base de datos en Excel.
- **Fase 10, 11 y 13 + Plan de mejoras (PR #14):** organigrama y logo, bajas y verificación de equipos, escáner continuo con pitido, historial completo de carros, tanqueos, revisión antes de salir y accesibilidad.

## Ya pasó a `main` desde `desarrollo` (PR #15 al #21)
> Todo esto ya está publicado. Lo que **no sé si se hizo** a mano es pegar `firestore.rules` en Firebase (Firestore Database > Rules > Publish) y volver a pegar los dos Workers en Cloudflare: si no se hizo, la app nueva con reglas viejas falla. Lo que sigue se hizo con los pasos de cada punto.
- **Arreglos de seguridad, reglas y fallos reales:**
  - `firestore.rules`: arreglado «No puedo» del conductor en reuniones con 2 o más camionetas, y optimizadas las reglas de compras y actas para no tocar el límite de 1.000 expresiones. *(Al pasar a `main`, volver a pegar `firestore.rules` en Firebase.)*
  - `agente/worker.js` y `avisos/worker.js`: `agente/worker.js` ya respeta el interruptor de personas de prueba y el correo confirmado; `avisos/worker.js` incluye extras de prueba y permisos por módulo. *(Volver a pegar ambos Workers en Cloudflare.)*
  - Sesión y avisos: limpieza de datos/hojas al pausar o cambiar permisos, desactivación de Push al salir, `sw.js` sin recargar la app abierta, y tarjetas de Inicio/campana alineadas con los permisos por módulo.
  - Módulos: gráfico de Reuniones agrupado por persona real, corrección de tanqueos por fecha, dueño en llegada de carros, viajes pasados de medianoche, protección `loteSeguro` en cambios de precio, espera al comprimir fotos en compras, alertas al Gerente general en sobrecostos/faltantes, escáner (foco con `Tab` y modo continuo sin cámara) y limpieza de utilidades compartidas (`UI.leerFoto`, `UI.fechaLocal`, `ExcelBD.cargarXlsx`).

- **Plantillas de rol, auditoría, Workers y contraseñas (de la investigación de 7 términos):**
  - Panel «Personas y permisos»: **plantillas de rol** (rol base + niveles + extras) que la Jefe aplica a varias personas, **historial de cambios de permisos** y marca de plantilla en cada persona. *(Pegar de nuevo `firestore.rules`.)*
  - `agente/worker.js` y `avisos/worker.js`: páginas permitidas por la variable `ORIGENES` (y `MODO_PRUEBAS` para «localhost»), encabezado de App Check permitido, límite de uso antes de leer la base y enlace opcional `LIMITE` de Cloudflare. *(Volver a pegar ambos Workers.)*
  - Mensaje claro para la política de contraseñas de Firebase (la política se fija en la consola: ver la guía).
  - `docs/requisitos/` (plantilla, ejemplo, preguntas de entrevista, requisitos no funcionales) y plantilla de issue «Requisito».
  - Decisión: **no migrar a PostgreSQL** (después, solo una copia de lectura para reportes). **Ley 1581: pendiente, para el final.**

- **Roles, vistas, carro asignado e inventario (plan en `.planes/`):**
  - Cada carro lleva su conductor (nombre y correo). **El Conductor ve solo su carro** (km, tanqueos, rendimiento y papeles, sin pesos y sin Reportes); Transporte, Bodega, Jefe y Gerentes ven todo y pueden agrupar por carro o por conductor.
  - **Compras:** las piden Jefe, Gerentes, Bodega, Compras y la Coordinadora; los demás piden solo material. Quien solo pide ve «Hay» o «No hay» (sin cantidades ni costos).
  - **Funciones por persona** en el panel (la Jefe da o quita: pedir compra, ver cantidades, ver todos los carros) y botón **Help (Ayuda)** en cada módulo.
  - Todo lo anterior lo **aplican las reglas de Firebase**, no solo la pantalla. Pruebas: 321 de reglas, 867 y 206 de pantalla.
  - **Reglas y app se publican JUNTAS.** Orden: 1) pegar `firestore.rules` en Firebase (Firestore Database > Rules > Publish); 2) (ya pasó a `main`); 3) entrar una vez con cada nivel (Conductor, Bodega, Jefe). Si se publica una sola, el Conductor y quien solo pide verán «sin permiso».
  - **Aviso:** los datos de ejemplo suben a la versión 23: la primera vez que entre la Jefe de prueba se borran y recargan (avisar antes de la presentación). Los Workers de Cloudflare no cambiaron.
  - Sin probar con servicios reales: las reglas en Firebase real, dos personas asignando el mismo conductor a la vez, «Recalcular» con cientos de artículos, los interruptores de funciones con cuenta propia, y el Conductor sin señal.

- **Matriz de roles y gastos (plan `.planes/plan-matriz-de-roles.md`):**
  - **Bodega ya no tiene Vehículos**; Transporte aprueba y asigna pero **no registra salidas ni llegadas** (las registra el Conductor de ese carro, la Jefe o quien tenga la función nueva «Registra salidas y llegadas de cualquier carro»). Colaborador y Financiero ya no ven Reuniones. El Conductor ya no ve «Compras» ni tarjetas con candado: lo que no puede usar no se muestra.
  - **Quien solo pide material lee solo lo suyo**, también las personas de prueba. **El Gerente pide material.** **Quien compra no recibe** (lo recibe otra persona de Bodega o la Jefe). La Jefe no autoriza compras.
  - **Panel «Personas y permisos»:** resumen en una línea por persona, funciones solo de los módulos que tiene, aviso antes de juntar aprobar con hacer, y funciones nuevas «Registra salidas…» y «Puede pedir un carro».
  - **Gastos de carros:** totales que cuadran (mismo rango del mes), novedades sin carro aparte, reparto por el conductor que llevaba cada registro y mantenimientos fuera del subtotal del conductor.
  - **Reglas y app se publican JUNTAS.** Orden: 1) pegar `firestore.rules` en Firebase (Firestore Database > Rules > Publish); 2) (ya pasó a `main`); 3) entrar una vez con cada nivel (Conductor, Transporte, Bodega, Jefe). Los Workers de Cloudflare **no cambian**.
  - **Aviso:** los datos de ejemplo suben a la **versión 24**: la primera vez que entre la Jefe de prueba se borran y recargan (avisar antes de la presentación).
  - Pruebas: 351 de reglas, más las de pantalla (ver el informe de la entrega). Sin probar con servicios reales: las reglas en Firebase real, las funciones con cuentas propias reales, y los gastos con meses de verdad.

- **Datos de ejemplo con historia (versión 25):** casi 6 meses inventados de carros (tanqueos, salidas y llegadas, novedades, mantenimientos con costo, un carro que cambió de conductor), 10 equipos más con su historial, 25 pedidos de material, 8 compras y 38 movimientos de bodega que cuadran con las existencias, y 7 reuniones con su carro y su gente. Todo lo registra el rol que de verdad puede hacerlo. Detalle en `GUIA-DE-LA-APP.md` (sección 19).
  - **Aviso:** los datos de ejemplo suben a la **versión 25**: la primera vez que entre la Jefe de prueba se borran y recargan (avisar antes de la presentación). Para ver gastos, usar Reportes en «Últimos 3 meses» o «Todo». No cambian reglas ni Workers.
  - Sin probar con servicios reales: la carga de los 405 documentos en el Firebase real (en el emulador sí pasa) y cómo se ve con el teléfono de cada persona.

- **Sedes y perfiles nuevos — Fase 1 (plan `.planes/plan-sedes-perfiles-camara.md`):**
  - Vehículos y Equipos quedan separados por **sede (Bogotá, Riohacha y Guamal)** en la app y en `firestore.rules`: cada Transporte y Encargado de equipos ve y maneja solo su sede, salvo con el extra `todasSedes` (Wilson Muñoz ve las 3 sedes; Jefe, Gerente, Consulta y Soporte ven las 3, con filtro y resumen «Cómo está cada sede»). El Conductor sigue viendo solo su carro y Bodega sigue viendo las 3 bodegas (abriendo filtrada en su sede).
  - Se agregaron **11 personas de ejemplo** en «Sedes regionales (personas de ejemplo)», la entrada ahora trae **«Agrupar por: Unidad / Sede»** con línea de «qué ve» en cada tarjeta, la Jefe puede cambiar la sede de un equipo («Cambiar de sede») y la sede/`todasSedes` de cuentas propias en el panel, y la guía trae la sección 20 «Sedes: quién ve qué».
  - **Reglas y app se publican JUNTAS: pegar `firestore.rules` en Firebase antes de pasar a `main`** (y volver a pegar `avisos/worker.js` en Cloudflare por el extra `todasSedes` de Wilson).
  - **Aviso:** **los datos de ejemplo suben a la versión 27** (7 carros, 57 personas y `sede` en todos los documentos de Vehículos y Equipos): la primera vez que entre la Jefe de prueba se borran y recargan (avisar antes de la presentación).
  - Sin probar con servicios reales: las reglas en Firebase real, el Worker `avisos/worker.js` desplegado en Cloudflare, y el cambio de sede con cuentas propias y teléfonos reales.

- **Revisión rápida, desplegables, Equipos más simple y cámara del teléfono — Fase 2 (plan `.planes/plan-sedes-perfiles-camara.md`, sección 3):**
  - **Revisión preoperacional rápida:** botones **«Todo bien»** y **«Limpiar»** en salida y llegada de carros, actualizando el contador «Faltan N de 15» y manteniendo los 4 críticos y sus alertas.
  - **Fotos con la cámara del teléfono primero:** `Camara.tomar()` abre la cámara nativa del teléfono con lector EXIF propio (< 3 min → `origen: 'telefono'` y sello «Tomada con la cámara del teléfono»; más vieja → `origen: 'archivo'` y aviso de galería), orientación automática, serie guiada «Foto 2 de 5» con miniaturas y repetir, cámara en vivo de la app como segunda opción con `ImageCapture.takePhoto()`, y tamaños nuevos (suelta 1600 px; serie 1280 px y < 170.000 caracteres por foto).
  - **Desplegables y Equipos más simple:** filtros de 5 opciones o más pasan a desplegable (tipo en Equipos, historial en Vehículos, categoría en Bodega y estado en Compras); las tarjetas de Equipos muestran código grande, estado, sede, quién lo tiene, botón principal «Entregar» / «Recibir» y menú «Más».
  - **Reglas y app se publican JUNTAS: pegar `firestore.rules` en Firebase antes de pasar a `main`** (`fotoInfoOk` ahora acepta `'telefono'`; los datos de ejemplo siguen en la versión 27). Sin probar en teléfonos reales (cámara nativa Android/iOS, EXIF de cámara real y GPS en campo) ni en el emulador de reglas (lo corre Claude).

- **Avisos y notificaciones por sede — Fase 3:**
  - La **campana**, las cifras de **Inicio** para Bodega y las **notificaciones al teléfono** respetan la sede (`Bogotá`, `Riohacha`, `Guamal`): cada conductor, Transporte, Encargado de equipos y Bodega recibe solo los avisos de su sede (y los generales sin sede); Gerentes, la Jefe, Compras, la Coordinadora, Financiero, Soporte y quien tenga `todasSedes` reciben todos.
  - **Al publicar (todo junto):** 1) pegar `firestore.rules` en Firebase (agrega `sede` opcional en `avisos`); 2) **volver a pegar `avisos/worker.js` en Cloudflare**; 3) **apagar y volver a activar los avisos** en los teléfonos que ya los tenían activos para que quede guardada su sede (los viejos quedan como Bogotá). Los datos de ejemplo suben a la **versión 28** (sede en avisos de ejemplo).
- **Cámara con sello y horas (versión 26 de los datos de ejemplo):** las fotos de novedades, tanqueos, salidas y llegadas, la factura de una compra y la lista firmada de un acta se toman con la cámara de la app: sale una franja con fecha, hora de Colombia (12 horas, a. m. / p. m.) y coordenadas del GPS, el GPS es opcional y nunca bloquea la foto, y si la cámara no abre se puede usar la del teléfono (queda marcada «No se tomó en la app»). Se guarda `fotoInfo` y `servidorEn` (hora del servidor) y las reglas revisan los dos. Los historiales de carros muestran la hora y las reservas la guardan.
  - **Reglas y app se publican JUNTAS** (`firestore.rules` trae `fotoInfo`, `servidorEn` y la hora en las reservas). Los datos de ejemplo suben a la **versión 26**: se recargan la primera vez que entre la Jefe de prueba (avisar antes de la presentación). Los Workers no cambian.
  - Sin probar con servicios reales: la cámara y el GPS en teléfonos reales (Android y iPhone), dentro de WhatsApp y sin señal, y las reglas nuevas en el Firebase real.

- **Informes para la reunión del miércoles y base de datos en Excel (Fases A, B y C — plan `.planes/plan-informes-reunion.md`):**
  - Informes listos en los 4 módulos (Vehículos, Inventario, Equipos y Reuniones) más el **Informe general** en Inicio para Jefe y Gerentes, con semana de miércoles a martes (hora de Colombia), PDF en A4 y Excel, documentados en `GUIA-DE-LA-APP.md` (sección 21).
  - «Descargar base de datos» ahora incluye hoja «Instrucciones» (3 pasos y colores), «Resumen» con fórmulas `COUNTIF`/`COUNTIFS`, ayuda en cada celda, validación de fechas `dd/mm/yyyy`, columna «¿Lista?» con formato condicional, y descarga también para quien tiene permiso de informe sin permiso de subida.
  - **Fase D1 (en `desarrollo`, pendiente de revisión y paso a `main`):** cifras clave auditadas contra las pantallas «Resumen» y documentadas en `docs/indicadores.md` (fechas vacías en `fechaCol`, costo total de carros, compras por bodega real y `fechaCompra`, separación «del período» vs «a hoy» sin flechas `▲`/`▼` en fotos de hoy, y porcentajes sin división por cero). Cada informe ahora trae explicación bajo cada cifra (y columna «Qué significa» en Excel), frase de lectura bajo cada gráfica, «Quién» en recomendaciones, glosario corto y descarga dinámica por áreas, secciones de Inventario y partes (con memoria en `sessionStorage`). Sin cambios en `firestore.rules`, Workers ni `datos-demo.js`.
  - **Fase D2 (en `desarrollo`, pendiente de revisión y paso a `main`):** resúmenes más detallados y tocables en Inventario (Resumen y Panorama unificados en una función común), Vehículos y Equipos, con selector de período (Este mes, Mes anterior, Semana de la reunión, Últimos 3 meses) y hoja común «Detalle» (`detalle.js`, `#shDetalle`) con paginación de 50 en 50, total, acceso directo a cada registro y descarga en Excel («Descargar este detalle»). Sin cambios en `firestore.rules`, Workers, `personas.js`, `config.js` ni `datos-demo.js`.
  - **Aviso:** los datos de ejemplo siguen en la **versión 29**. **No hay cambios en `firestore.rules` ni en los Workers de Cloudflare.**

## Pendiente por hacer
1. **Conectar Gemini en Cloudflare** (Fase 6): pegar `GEMINI_API_KEY` en el Worker `agente-demo` y probar con correos reales de ejemplo.
2. **Inventario (resto de Fase B):** préstamos de herramientas y pedidos de material con varias líneas.
3. **Pulido para presentación (Fase 7):** modo presentación y guion.
4. **Después de las plantillas:** Ley 1581 (aviso de privacidad y autorización; lo revisa jurídica), App Check, doble verificación para Jefe y Gerente general, fotos fuera de los documentos y lectura solo de lo que cambió, y plan de pago de Gemini si el agente va a leer correos reales.
5. **App real (copia privada, otro Firebase):** apagar personas de prueba (`PERSONAS_PRUEBA = false` + interruptor en la app), activar Firebase App Check y migrar a proyecto privado.

## Cómo se trabaja
Ver `CLAUDE.md`: rama `desarrollo`, a `main` solo con el «sí» de Jeiler, `npm run lint` y `npm run pruebas` antes de entregar, solo datos inventados.
