# Notas de seguridad T5b

## #7 · Resumen semanal y alertas de presupuesto

El robot comprueba el perfil actual de la persona asignada en el proyecto. Exige `activo: true`, Inventario en nivel `proyecto`, `coordina`, `finanzas`, `gerente` o `jefe`, y confirmación explícita si el perfil contiene ese dato. Un ajuste de Inventario prevalece sobre el rol. La comprobación del coordinador exige un perfil incluso en la demo.

Cada omisión indica «destinatario sin permiso» con el correo y el proyecto en el resultado. El estado de la automatización conserva la cantidad y los códigos de los proyectos omitidos, incluso en corridas sin envíos. Las alertas enviadas a Dirección conservan su marca habitual para evitar repeticiones.

## #5 · Verificación de compras y pedidos de la cola

El robot consulta por REST la operación indicada por el enlace de cada correo pendiente del lote. Comprueba el estado, el total y el destinatario. Genera el asunto, el resumen, el proyecto y las filas a partir de los datos de la operación. Los pedidos llevan total cero y muestran las cantidades pedida y entregada según el registro.

Una operación ausente, un enlace inválido o un dato que difiere deja el correo en `error` con el mensaje «No coincide con la operación». Esto incluye avisos antiguos cuyo destinatario ya no puede comprobarse. Los problemas temporales de lectura siguen los tres intentos de la cola. Los demás correos del lote siguen su curso.

La comprobación usa el estado que tiene la operación al momento de leerla. Un aviso viejo puede quedar en error si la operación ya avanzó. Este cambio verifica los datos contra la operación actual. La autorización de quién puede crear cada transición y la comprobación de que el aviso se generó en la misma escritura corresponden a las reglas de Firestore.

## #8 · Renovación y baja de avisos

La app vuelve a enviar una suscripción existente al iniciar sesión o al recibir cambios de perfil. El Worker consulta el perfil actual al renovar y aplica una vigencia de 14 días. Al cumplir 14 días desde su última alta, las suscripciones antiguas quedan fuera de los envíos nuevos, aunque el registro aún exista.

Al cerrar sesión o detectar que la cuenta fue pausada, la app da de baja la suscripción del navegador y solicita su eliminación al Worker. El Worker permite quitar la suscripción de la misma cuenta con un token válido, incluso si su acceso está pausado.

Un cambio de permisos puede tardar hasta que la persona vuelva a abrir la app con conexión. Si el dispositivo sigue desconectado o la renovación falla, rige la fecha de vencimiento desde su última alta o renovación. Volver a activar los avisos después de una baja requiere la acción habitual en la app.

## Verificación local

- `node pruebas/automatizaciones-n8n.mjs` pasó 51 casos de destinatarios vigentes y omitidos, reconstrucción de correos, errores aislados y verificación de los cinco flujos generados.
- `node pruebas/push.mjs` pasó 41 casos en Chrome, incluidos la renovación de una suscripción existente y la baja después de una renovación en curso.
- `node pruebas/worker.mjs` pasó 130 casos con servicios simulados, incluidos renovación, vencimiento, baja de la cuenta pausada y cambios de rol, sede y permisos.
- `node pruebas/prueba.mjs` pasó 1307 casos en Chrome. `npm run lint` terminó con cero errores.
