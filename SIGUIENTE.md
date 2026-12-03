# Lo que sigue en `demo-app-control`

## Ya está en `main` (publicado en GitHub Pages)
- **Fases A y S (Permisos, invitaciones y seguridad):** personas y permisos solo de la Jefe, niveles por módulo y por persona, invitaciones por Excel, correo confirmado, acceso con Google y reglas de Firebase probadas en el emulador (`npm run reglas`).
- **Fase B (Inventario a fondo):** las 3 bodegas (Riohacha, Guamal y Bogotá), Panorama de la Jefe, compras con varias líneas y cotizaciones, monto del Gerente general con autorización en dos pasos, kárdex y base de datos en Excel.
- **Fase 10, 11 y 13 + Plan de mejoras (PR #14):** organigrama y logo, bajas y verificación de equipos, escáner continuo con pitido, historial completo de carros, tanqueos, revisión antes de salir y accesibilidad.

## En rama `desarrollo` (pendiente de aprobar para pasar a `main`)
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
  - **Reglas y app se publican JUNTAS.** Orden: 1) pegar `firestore.rules` en Firebase (Firestore Database > Rules > Publish); 2) pasar `desarrollo` a `main` solo con el «sí» de Jeiler; 3) entrar una vez con cada nivel (Conductor, Bodega, Jefe). Si se publica una sola, el Conductor y quien solo pide verán «sin permiso».
  - **Aviso:** los datos de ejemplo suben a la versión 23: la primera vez que entre la Jefe de prueba se borran y recargan (avisar antes de la presentación). Los Workers de Cloudflare no cambiaron.
  - Sin probar con servicios reales: las reglas en Firebase real, dos personas asignando el mismo conductor a la vez, «Recalcular» con cientos de artículos, los interruptores de funciones con cuenta propia, y el Conductor sin señal.

## Pendiente por hacer
1. **Conectar Gemini en Cloudflare** (Fase 6): pegar `GEMINI_API_KEY` en el Worker `agente-demo` y probar con correos reales de ejemplo.
2. **Inventario (resto de Fase B):** préstamos de herramientas y pedidos de material con varias líneas.
3. **Pulido para presentación (Fase 7):** modo presentación y guion.
4. **Después de las plantillas:** Ley 1581 (aviso de privacidad y autorización; lo revisa jurídica), App Check, doble verificación para Jefe y Gerente general, fotos fuera de los documentos y lectura solo de lo que cambió, y plan de pago de Gemini si el agente va a leer correos reales.
5. **App real (copia privada, otro Firebase):** apagar personas de prueba (`PERSONAS_PRUEBA = false` + interruptor en la app), activar Firebase App Check y migrar a proyecto privado.

## Cómo se trabaja
Ver `CLAUDE.md`: rama `desarrollo`, a `main` solo con el «sí» de Jeiler, `npm run lint` y `npm run pruebas` antes de entregar, solo datos inventados.
