# Propuesta para corregir o retirar datos de una cuenta

Propuesta para revisión de jurídica y TI. Solo se implementó la versión mínima descrita a continuación. Las opciones de supresión y corrección siguen en estudio.

## Qué hace la versión mínima y qué no

En **Personas y permisos**, el Administrador con cuenta propia elige **Retirar**, indica el número de caso y un motivo breve y escribe **RETIRAR**. Evita datos sensibles en el motivo. Para una ausencia temporal usa **Pausar**. El retiro es definitivo en la app. Para regresar se necesita una cuenta nueva con otro correo. Las cuentas de Dirección y de Administración se gestionan en consola.

La app bloquea el perfil, lo excluye de las plantillas, cancela la invitación pendiente y asigna un consecutivo como **Persona retirada #3**. Todo se guarda junto con la auditoría. Si dos administradores usan el mismo número al tiempo, uno debe revisar el perfil y reintentar. El historial de la persona permite al Administrador recuperar el caso y estos pasos.

1. En Firebase abre **Authentication → Users**, busca el correo y comprueba el UID (identificador de la cuenta).
2. Elige **⋮ → Disable account**, confirma y verifica la baja. La app no deshabilita Authentication ni cierra sesiones por sí sola. Las reglas ya impiden leer los datos en el servidor. Comprueba la salida en los dispositivos disponibles.
3. Si hay avisos al celular, retira en Cloudflare las suscripciones de **AVISOS** que empiezan por `u:<uid>:` en todos los dispositivos.

Solo el Administrador y la Jefe con cuenta propia pueden leer `retiros/<uid>`, con identidad, rol, fecha, responsable, caso y motivo. En el detalle de compras y pedidos pueden consultar el nombre original. Las cuentas activas y el robot pueden leer `aliasRetiros/<uid>` con el alias y el correo en minúscula. El correo queda disponible técnicamente aunque se oculte en pantalla. El índice privado `correosRetirados` impide reutilizarlo.

**Alcance para jurídica.** La app y los flujos nuevos de n8n sustituyen los datos vinculados por UID o correo. Un nombre suelto, texto libre, firma, foto o sello puede seguir identificando a alguien. No se compara por nombre porque hay homónimos. Los documentos históricos se conservan íntegros. Quien tenga permiso para leerlos podría ver los datos originales por fuera de la pantalla. No se modifican copias antiguas de Drive, exportaciones previas, datos ya descargados ni correos enviados. El retiro no equivale a una eliminación de datos. Jurídica debe definir plazos y tratamiento de las excepciones.


## Qué puede pedir la persona

La persona titular de los datos puede pedir que se corrijan o actualicen y presentar un reclamo para que se supriman. La empresa debe revisar el caso y responder. Jurídica define qué se puede retirar y si existe una obligación legal o contractual que exige conservar alguna parte. Retirarse de la empresa y presentar un reclamo son situaciones que pueden coincidir y deben quedar registradas por separado. [Ley 1581, arts. 8, 14 y 15](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981).

## Por qué borrar el perfil resulta insuficiente

Los movimientos de bodega, compras y actas o historiales de equipos guardan nombres de las personas que intervienen y, según la operación, correos, roles o identificadores internos. Auditoría guarda el identificador y correo de quien cambió los permisos y el identificador del perfil afectado. Quitar la ficha de la persona dejaría esos datos en otros registros y podría dificultar saber quién hizo cada operación (`inventario.js`, `equipos.js`, `gente.js`, `firestore.rules`).

## Qué hacer con cada dato

| Lugar | Propuesta |
| --- | --- |
| Perfil `usuarios/<uid>` | Dejar `activo: false`, conservar el identificador interno y el rol necesario para el rastro, y cambiar el nombre por «Persona retirada #<número>». Vaciar el correo como primera opción. Un correo convertido en huella permitiría compararlo de nuevo con correos conocidos, así que solo usar esa opción si jurídica aprueba una finalidad y un método. Quitar otros datos del perfil que ya no hagan falta (`nube.js`, `firestore.rules`). |
| Firebase Authentication | Deshabilitar la cuenta y cerrar sus sesiones. Cuando el alcance aprobado incluya ese servicio y se cumpla el plazo de conservación, eliminar la cuenta de acceso y verificar la baja. Mantener el identificador histórico necesario en Firestore (`nube.js`, `firestore.rules`). |
| Suscripciones y fotos | Dar de baja todas las suscripciones de la cuenta en Cloudflare. Retirar fotos personales, ubicación, firmas y cédulas cuando proceda. Revisar `hojas`, `equipos`, `entregas`, `novedades`, `tanqueos`, `compras` y `necesidades`. Si hay una obligación de guardar una evidencia, registrar el motivo, restringir el acceso y fijar su fecha de revisión. El sello puede estar dentro de la foto y también en el registro (`avisos/worker.js`, `equipos.js`, `vehiculos.js`, `inventario.js`, `reuniones.js`, `camara.js`). |
| Registros históricos | Conservar la operación, su fecha, el identificador interno de quien actuó y el rol que tenía, donde puedan verificarse. Sustituir nombres y correos en los campos y textos aprobados. Algunos registros antiguos solo traen nombre o texto. Si la identidad o el rol histórico quedan por confirmar, no hacer reemplazos por coincidencia de nombre ni asignarles el rol actual. Conservar las excepciones que decida jurídica con acceso restringido (`inventario.js`, `equipos.js`, `gente.js`, `firestore.rules`). |
| Copias y otros lugares | Revisar invitaciones, avisos internos, n8n, Sheets, histórico de Drive, Gmail y exportaciones bajo control de la empresa. Aplicar la decisión aprobada para cada copia y evitar que una restauración vuelva a mostrar datos retirados (`nube.js`, `firestore.rules`, `automatizaciones/n8n/logica.js`, `GUIA-DE-LA-APP.md`). |

Si el identificador o el historial todavía permite reconocer a la persona, se trata de **seudonimización**, que consiste en reemplazar datos directos por un código. Jurídica debe definir cuándo el resultado puede considerarse anónimo y qué acceso dar al rastro que se conserva.

## Dos formas de ejecutarlo

| Opción | Cómo funcionaría | Ventajas y costos |
| --- | --- | --- |
| A. Manual al principio | TI aplica la decisión revisada por jurídica desde las consolas de Firebase y Cloudflare. Ver pasos abajo. | Puede probarse sin cambiar la app. Requiere tiempo y una segunda revisión para cubrir todos los registros y copias. |
| B. Botón para el Administrador | El botón recibe el número de solicitud, muestra el alcance y ejecuta un proceso con permisos controlados. Registra quién autorizó y quién ejecutó cada cambio. Si un servicio falla, queda pendiente y puede reintentarse sin repetir lo que ya funcionó. | Da un trámite más uniforme y fácil de revisar. Requiere desarrollo, pruebas, manejo de errores y un servicio restringido para las operaciones que la app no puede hacer hoy (`firestore.rules`, `avisos/worker.js`). |

### Opción A, paso a paso

1. Abrir el trámite con un número de caso, verificar la identidad por el canal autorizado y confirmar el `uid` y el proyecto de Firebase que corresponden. Pedir a jurídica la decisión por escrito sobre qué corregir, suprimir o conservar. Si es solo una corrección, aplicar el cambio aprobado en los lugares pertinentes y pasar al paso 6.
2. Probar el recorrido con una cuenta ficticia. En el caso aprobado de retiro, abrir Firestore, localizar `usuarios/<uid>` y marcar `activo: false`. En Authentication, deshabilitar la cuenta y cerrar las sesiones con los medios administrativos disponibles. Verificar que la persona ya no puede acceder a los módulos (`nube.js`, `firestore.rules`).
3. En Cloudflare, localizar y retirar las entradas de `AVISOS` asociadas al `uid`. Confirmar que se revisaron todos los dispositivos, incluso los que estaban apagados. El retiro de los permisos de la app no limpia por sí solo esas entradas (`avisos/worker.js`).
4. En Firestore, anotar las colecciones y campos afectados, revisar referencias antiguas y confirmar coincidencias antes de editar. Aplicar el nombre de reemplazo, el retiro del correo y de los adjuntos aprobados. Normalizar el rastro autorizado sin perder la fecha ni el hecho que registra cada entrada. Limitar estas operaciones a TI autorizado, con revisión de otra persona (`firestore.rules`).
5. Aplicar la decisión en copias y servicios externos. Si jurídica autorizó la eliminación de la cuenta en Authentication, hacerla cuando corresponda y comprobar que no queden credenciales activas. Registrar lo que dependa de un tercero o de un plazo de conservación (`nube.js`, `automatizaciones/n8n/logica.js`).
6. Verificar el resultado con una segunda persona. Guardar el comprobante de ejecución con el número de caso y responder por el canal aprobado. Si un paso falla, registrar el punto pendiente y retomarlo antes de cerrar el caso.

### Reglas que habría que revisar para la opción B

- `usuarios` tiene `allow delete: if false`. La propuesta conserva esa prohibición. La actualización normal del Administrador tampoco permite cambiar nombre o correo. Si el botón escribe directo en Firestore, requeriría un permiso de actualización específico y limitado. Si escribe mediante un servicio con acceso administrativo, ese servicio debe validar la autorización y limitar qué campos cambia (`firestore.rules`).
- `auditoriaPermisos` solo admite las acciones `aplicar-plantilla` y `cambio-manual`, y bloquea la edición y el borrado. El nuevo trámite requiere una acción autorizada y comprobable o un registro de solicitudes de acceso restringido. Los ajustes de texto aprobados para el historial antiguo deben pasar por una operación controlada, manteniendo las protecciones ordinarias de `movimientos`, `compras`, `equipos`, `hojas` y auditoría (`firestore.rules`).
- La suscripción se guarda en Cloudflare. La ruta actual de baja opera sobre la suscripción de la cuenta autenticada. Retirar todas las suscripciones de otra cuenta requiere una operación administrativa específica (`avisos/worker.js`).

## Registro de la solicitud y plazos

| Qué registrar | Contenido mínimo |
| --- | --- |
| Recepción | Número de caso, fecha, tipo de solicitud, quién la pidió y canal de respuesta. Guardar solo la información necesaria para acreditar la identidad. |
| Decisión | Quién aprobó, fecha, alcance y motivo de lo que se conserva. Indicar el plazo y la fecha de próxima revisión. |
| Ejecución y cierre | Quién la hizo y quién revisó, fechas, sistemas atendidos, tareas pendientes, resultado y fecha de respuesta. Evitar copiar claves, fotos, firmas o cédulas al registro del trámite. |

- **Consultas. 10 días hábiles desde el recibo. Confirmar con jurídica.** Si hay demora, informar el motivo y la nueva fecha, con hasta 5 días hábiles adicionales. [Ley 1581, art. 14](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981).
- **Reclamos. 15 días hábiles desde el día siguiente al recibo. Confirmar con jurídica.** Si hay demora, informar el motivo y la nueva fecha, con hasta 8 días hábiles adicionales. [Confirmar también cómo marcar un reclamo en trámite y tratar solicitudes incompletas]. [Ley 1581, art. 15](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981).

## Preguntas abiertas para jurídica y TI

- ¿Qué registros se deben conservar, durante cuánto tiempo y quién podrá consultarlos?
- ¿Quién atiende, autoriza, ejecuta y revisa una solicitud, incluidas las que afecten cuentas de Dirección?
- ¿Cuándo basta deshabilitar la cuenta y cuándo se debe eliminar de Authentication? ¿Queda alguna razón para conservar una referencia al correo?
- ¿Cómo se atienden listas firmadas, evidencias con varias personas, copias ya compartidas y datos de comunidades?
- ¿Cómo se acredita el resultado cuando una copia queda bajo custodia de un proveedor o debe esperar su vencimiento?

## Qué haría yo primero

1. Acordar con jurídica el alcance, los plazos y el responsable del trámite.
2. Probar la opción manual con una cuenta ficticia, un aviso en el teléfono y una copia en Drive. Comprobar que se pierde el acceso y que el movimiento histórico sigue visible para quien corresponda.
3. Usar los hallazgos de esa prueba para decidir si vale la pena construir el botón.
