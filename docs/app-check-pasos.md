## App Check

App Check ayuda a Firebase a reconocer las solicitudes que vienen de la app. El código está listo y queda apagado mientras `APPCHECK_SITE_KEY` esté vacío en `config.js`.

1. En la consola de reCAPTCHA, registra el sitio con **reCAPTCHA v3**. Pon el dominio de Firebase Hosting donde se abre la app y los otros dominios desde los que se use. Tendrás una llave del sitio y una clave secreta. En Firebase, abre **App Check > Apps**, elige la app web, selecciona **reCAPTCHA v3** y registra la clave secreta allí. Para las pruebas en `localhost` o `127.0.0.1`, Firebase indica usar un token privado desde **App Check > Apps > Administrar tokens de depuración**. Pásalo como `window.APPCHECK_DEBUG_TOKEN` antes de que la app inicie Firebase y mantenlo fuera de los archivos. [Registro de reCAPTCHA v3](https://firebase.google.com/docs/app-check/web/recaptcha-provider) y [pruebas locales](https://firebase.google.com/docs/app-check/web/debug-provider).
2. Pega la **llave del sitio** en `APPCHECK_SITE_KEY` dentro de `config.js` y publica la app cuando estés listo. La clave secreta se queda en la consola de Firebase.
3. Deja **Enforce (hacer cumplir)** apagado. Durante unos días revisa **App Check > APIs** y compara cuántas solicitudes aparecen verificadas y cuántas quedan sin verificar. [Métricas de App Check](https://firebase.google.com/docs/app-check/monitor-metrics).
4. Cuando casi todas aparezcan verificadas y pasen las pruebas de los pasos 5 y 6, activa **Enforce (hacer cumplir)** para **Firestore**. Hazlo también para **Authentication (inicio de sesión)** si tu consola ofrece esa opción y el ingreso pasó las pruebas. La disponibilidad en el proyecto está por confirmar. [Cómo activar el cumplimiento](https://firebase.google.com/docs/app-check/enable-enforcement).
5. **Importante antes de exigir App Check en Firestore.** El robot de n8n lee y escribe en Firestore directamente por la API REST. Está por confirmar si seguirá funcionando cuando Firestore exija App Check. En un entorno de prueba, comprueba las lecturas y escrituras con **Enforce** activado y `destinoPrueba` puesto para que los correos lleguen solo a tu buzón. Si algún flujo queda bloqueado, deja Firestore en modo de medición con **Enforce** apagado. La decisión de exigirlo queda pendiente.
6. Antes de activar **Enforce**, prueba el ingreso y las acciones habituales en los teléfonos de las personas del grupo piloto. Los equipos viejos o con bloqueadores de reCAPTCHA podrían fallar. Confirma el resultado con la app conectada a Firebase.

### Línea para «Antes de pasar a uso real» en la guía

- App Check — código listo, falta la consola. Sigue los pasos de seguridad y confirma que funcionan n8n y los teléfonos del grupo piloto antes de exigirlo.
