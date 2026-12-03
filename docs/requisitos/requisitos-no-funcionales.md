# Requisitos no funcionales por definir

Propuesta para discutir con la empresa. Los números son **estimados** y se cierran en las entrevistas y en el piloto.

| Tema | Pregunta a cerrar | Propuesta inicial |
|---|---|---|
| Disponibilidad | ¿Cuánto tiempo caída es aceptable? | En horario laboral, dependiendo solo de Firebase y Cloudflare. Escribir qué hacer si fallan (por ejemplo, una planilla de respaldo). |
| Tiempo de respuesta con ~500 personas | ¿Cuánto puede tardar abrir Inventario? | Menos de 3 s con buena señal (estimado). Riesgo real: hoy cada sesión escucha colecciones **completas** (`app.js` `escucharTodo`, `nube.js` `escuchar`); con 10.000 artículos y un kárdex que crece, la primera carga se vuelve lenta y cara. |
| Costo por lecturas | ¿Hay techo mensual? | Cada lectura cuesta US$ 0,03 por 100.000 (50.000 al día gratis). Ver `SIGUIENTE.md` y el informe de costos. |
| Sin señal | ¿Qué se debe poder hacer sin señal? | Firestore ya guarda caché en el dispositivo (`nube.js`, `persistentLocalCache`), pero `sw.js` solo guarda el lector de códigos: si se abre la app sin señal y sin haberla abierto antes, no carga. Los movimientos de stock con transacción no se guardan sin señal. |
| Respaldo | ¿Cada cuánto, por cuánto tiempo, quién restaura? | Activar los respaldos programados de Firestore en el proyecto real y probar una restauración. Precio por confirmar. |
| Auditoría | ¿Qué cambios deben quedar registrados? | Ya hay historial que solo crece en compras y equipos. Los cambios de permisos quedan en `auditoriaPermisos` (ver `GUIA-DE-LA-APP.md`). Falta en borrados. |
| Accesibilidad | ¿Hay personas con baja visión o celulares viejos? | Tomar WCAG 2.2 nivel AA como guía (contraste, tamaño de botones, textos alternativos en fotos). |
| Privacidad | ¿Quién ve cédulas y fotos? | Pendiente: Ley 1581 (se deja para el final). |
| Tamaño de fotos | ¿Calidad mínima? | Hoy van en base64 dentro del documento, y Firestore admite como máximo 1 MiB por documento. Con 5+5 fotos por viaje, conviene sacarlas a un almacenamiento de archivos (R2 o SharePoint). |
