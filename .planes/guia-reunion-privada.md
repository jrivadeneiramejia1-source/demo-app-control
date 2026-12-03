# Guía privada para la reunión (no se entrega)

*(3 dic 2026. Para Jeiler. Va con las 14 diapositivas y con el resumen en PDF.)*

## 0. Antes de entrar

1. **Llena tu motivo** en la diapositiva 3 y en la sección 1 del PDF. Si me lo dictas, regenero los dos archivos.
2. **Abre el PowerPoint una vez en tu computador.** Yo solo lo vi en LibreOffice; las letras pueden verse un poco distintas.
3. **Confirma el número de carros.** Las fotos (diapositiva 6) se calcularon con 30 a 50 carros, uno por conductor. Si no es así, la cuenta es: **fotos por día = carros × viajes × 10**.
4. **Confirma el dólar del día.** Usé $3.300.
5. **Los cambios por día se miden en el piloto.** En la diapositiva 12 se muestran tres casos (1.000, 3.000 y 6.000 cambios al día) para que veas cómo sube el costo; no son una predicción.
6. **Las horas son estimaciones tuyas, no mediciones.** Dilo así si preguntan.

## 1. Guion por diapositiva (qué decir)

| # | Diapositiva | Qué decir |
|---|---|---|
| 1 | Portada | «Hoy les traigo qué hace falta para pasar Control de la prueba a la aplicación real, qué se usaría de Microsoft y cuánto costaría.» |
| 2 | Qué es Control | Los cuatro módulos en una frase cada uno. «Cada persona ve solo lo de su cargo.» |
| 3 | Por qué se hizo | **Tu motivo, con tus palabras.** Luego los tres resultados: menos tiempo buscando, compras con rastro, alertas a tiempo. |
| 4 | Así se ve | Si quieres, abre la app en vivo y muestra el tablero, una compra y un carro. «Los casos son inventados; solo los nombres y cargos son del organigrama.» |
| 5 | Seguridad | 265 pruebas, 14 roles, el historial no se borra. **Di lo que falta:** App Check y la prueba con el sistema real. |
| 6 | Los números | «Estos son los números con los que calculé todo.» Lee la cuenta de las fotos. |
| 7 | Qué hay que hacer | Recorre la tabla. Destaca dos: la **sincronización por cambios** y las **fotos fuera de la base de datos**, que hacen falta con o sin Microsoft. Total: 152 a 282 horas. |
| 8 | Qué de Microsoft | Las seis herramientas, una frase cada una con su ejemplo. |
| 9 | Cuatro ejemplos | Cuenta uno o dos paso a paso (foto de un carro y compra por autorizar). |
| 10 | Qué se le pide a TI | **Esta es la diapositiva para TI.** Léela despacio y deja que anoten. Insiste en que las claves se pegan directo, nunca por chat. |
| 11 | Helisa | «Helisa tiene una herramienta oficial, Conekta, y también “Enviar a Excel”. Hay que confirmar el precio y si funciona con su servicio en la nube.» |
| 12 | Cuánto cuesta cada mes | Explica la fórmula y el recuadro de abajo: sin la sincronización por cambios, la cuenta sube mucho. «Con o sin Microsoft cuesta casi lo mismo; lo que cambia es el control.» |
| 13 | Cuánto tiempo | «Las horas dependen del tiempo que dedique por semana, y de las esperas de la empresa.» |
| 14 | Lo que hay que acordar | Pide una respuesta a cada una de las seis. Cierra con eso. |

## 2. Cómo funciona cada herramienta de Microsoft (para que lo expliques)

**Cuenta de la empresa (Entra ID).** Es el sistema que guarda el correo y la clave de cada persona de la empresa. Control le dice a Microsoft «¿esta persona es de la empresa?» y Microsoft contesta. Ventajas: no hay claves nuevas y, si TI da de baja a alguien, ya no entra. Para que funcione, TI hace un «registro de aplicación» y Firebase usa el ID y la clave de ese registro.

**SharePoint.** Son las carpetas en la nube de la empresa. Control guardaría ahí las fotos, las actas y los Excel. Se usa por medio de Microsoft Graph. En la base de datos de Control solo queda el enlace a cada archivo.

**Microsoft Graph.** Es el «puente» (una API: una puerta oficial para que un programa pida o mande datos). Con él un programa sube un archivo, lee una tabla de Excel o manda un mensaje a Teams.

**Excel en SharePoint.** Es un libro de Excel guardado en SharePoint. Graph puede leer sus tablas. Por eso el botón «Traer el Excel» no necesita que la persona lo descargue.

**Teams.** El chat de la empresa. Control mandaría el aviso «compra por autorizar» a un canal.

**Aprobaciones (Power Automate).** Un botón de «aprobar» o «rechazar» que llega por Teams o correo. Es un conector básico incluido en las licencias (confirmado en la documentación de Microsoft). Ojo: la app **ya** tiene aprobación en dos pasos por monto; hay que decidir cuál es la oficial (pregunta 2 de la diapositiva 14).

**Microsoft Lists.** Listas con columnas. **No se recomienda** como base de datos: una vista no puede pasar de unos 5.000 elementos (confirmado) y el inventario tendrá de 5.000 a 10.000.

**Lo que no se usa:** las partes de pago de Power Automate (como la acción «HTTP»), Power Apps, Power BI y Copilot.

## 3. Pasar a real sin las herramientas de Microsoft: pasos

1. **Cuentas de la empresa:** repositorio privado (GitHub), proyecto nuevo de Firebase y cuenta de Cloudflare, a nombre de la empresa, con Jeiler como colaborador. Nada de claves por chat.
2. **Firebase nuevo:** activar Authentication (correo y clave; Google es opcional), crear Firestore, pasar al plan **Blaze** (pide tarjeta; con él se cobra lo que pase de lo gratis) y poner **alertas de gasto**.
3. **Copia privada de la app:** pegar la configuración del proyecto nuevo, pegar `firestore.rules` en Firebase y probar con cada rol.
4. **Apagar las personas de prueba:** `PERSONAS_PRUEBA = false` y el interruptor de la Jefe en la app (borrar las cuentas de prueba **no** las apaga).
5. **Cloudflare:** publicar los servidores de avisos y del agente de correos, crear el espacio de avisos (KV) y pegar ahí las claves. Las claves las pegas tú directo en Cloudflare.
6. **App Check.**
7. **Sincronización por cambios, fotos fuera de la base de datos (R2) y guardar la app en el celular.**
8. **Cuentas y usuarios:** crear la Jefe y los Gerentes desde la consola de Firebase; la Jefe sube las invitaciones por Excel (hoy 200 filas por carga: son tres cargas para 500 personas, o se sube el tope) o reparte códigos de rol.
9. **Carga de datos:** artículos (5.000 a 10.000) y equipos (1.000 a 3.500) por Excel (hoy 300 filas por carga: hay que subir el tope o cargarlo en partes).
10. **Pruebas con el sistema real y piloto de 2 semanas.**

**Con las herramientas de Microsoft se suma:** registrar la app en Entra ID, activar el proveedor Microsoft en Firebase, enviar las fotos a SharePoint, el botón «Traer el Excel», los informes automáticos y los avisos por Teams.

## 4. Cuentas y usuarios (lo que hay que tener en cuenta)

- **Gerentes y Jefes:** solo se crean desde la consola de Firebase (la app no los crea).
- **Resto de personas:** invitación (por Excel) o código de rol. La persona **no escoge su rol**.
- **Correo confirmado obligatorio** (por un enlace que llega al correo) y clave de **10 o más caracteres**.
- **Ingreso con Microsoft:** no necesita clave nueva. Solo sirve para quien tenga cuenta de Microsoft de la empresa. Los planes Business llegan hasta 300 licencias en total (confirmado): si la empresa tiene 500 personas, **no todas pueden tener cuenta de Microsoft con esos planes**. Quien no tenga entra con correo y clave.
- **Pausar a una persona** la detiene en todos los módulos.
- **Los datos reales de personas** (correos, nombres) se cargan solo en la copia privada, nunca en este repositorio público.

## 5. Preguntas probables y respuestas sugeridas

**Sobre la aplicación**

1. *¿Qué hace y por qué la hiciste?* → Los cuatro módulos, y tu motivo.
2. *¿En qué le sirve a la empresa?* → Menos tiempo buscando datos, compras con rastro, alertas de documentos de carros, historial de cada equipo, carro y artículo.
3. *¿Quién ve qué?* → Cada persona ve solo lo de su cargo. Quien no tiene permiso, no lo ve aunque intente saltarse la pantalla.
4. *¿Funciona sin internet?* → Guarda lo ya consultado, pero para guardar cambios necesita conexión. *(Si insisten, di que lo confirmas.)*
5. *¿Está terminada?* → Está en prueba con datos inventados. Falta probar con el sistema real y con personas reales.

**Seguridad y datos**

6. *¿Es segura?* → 265 pruebas de reglas (con pruebas de ataque), correo confirmado, rol por invitación, historial que no se borra. **Falta** App Check y la prueba con el sistema real.
7. *¿Dónde están los datos?* → Hoy en Firebase (Google). Las fotos irían a SharePoint (o Cloudflare R2). Si la política exige solo Microsoft, habría que revisarlo.
8. *¿De quién es la información?* → De la empresa. Por eso se propone que las cuentas queden a nombre de la empresa.
9. *¿Hay copias de seguridad?* → Hoy no hay respaldo automático; hay que definirlo. Firebase permite exportar copias. *(Es una decisión por tomar.)*
10. *¿Qué pasa si roban una cuenta?* → Con el ingreso Microsoft aplica la seguridad de la empresa. Se puede pausar a una persona al instante.

**Costos y tiempo**

11. *¿Cuánto cuesta cada mes?* → Con las cifras de la empresa, desde unos US$ 9 al mes (cerca de $30.000) y sube con los cambios diarios (diapositiva 12). Con o sin Microsoft cuesta casi lo mismo.
12. *¿Por qué no es una sola cifra?* → Porque depende de cuántos cambios haya al día en los datos, y eso solo se conoce con uso real. En el piloto se mide.
13. *¿Por qué es obligatoria la sincronización por cambios?* → Sin ella, cada apertura vuelve a leer todo y el costo sube de US$ 27 a 60 al mes por cada apertura diaria, solo con artículos y equipos (regla de Google, confirmada).
14. *¿Cuánto tarda pasar a real?* → De 152 a 282 horas sin Microsoft, de 216 a 388 con Microsoft. En semanas depende de las horas por semana. Más 2 semanas de piloto y las esperas de la empresa.
15. *¿Cuánto costó hacer la aplicación?* → Hacerla desde cero tomaría de 630 a 1.040 horas (estimado); costo = horas × valor de la hora. *(Tú decides si das un valor en pesos; tu costo real fue menor y debes decir cómo fue.)*
16. *¿Se paga licencia de Microsoft?* → No para lo que se propone: Aprobaciones, SharePoint y la cuenta de la empresa ya están en las licencias. Lo de pago (acción HTTP, Power Apps, Power BI) no se usa.

**Microsoft**

17. *¿Por qué usar Microsoft?* → Ya lo pagan, TI ya lo administra y mejora el ingreso, el almacenamiento y las aprobaciones.
18. *¿Por qué no todo en Microsoft?* → Lists se limita a unos 5.000 elementos por vista y habría que rehacer toda la seguridad.
19. *¿Todas las personas pueden entrar con Microsoft?* → Solo las que tengan cuenta de la empresa. Los planes Business llegan a 300 licencias; el resto entra con correo y clave.
20. *¿Qué necesitas de TI?* → Diapositiva 10: un registro de aplicación en Entra ID, un sitio de SharePoint y el permiso Sites.Selected con aprobación de un administrador.
21. *¿Las compras se aprueban en Teams?* → Se puede con Aprobaciones. Hay que decidir si la fuente oficial es la app o Teams.
22. *¿Se acaba el Excel manual?* → Sí, con el botón «Traer el Excel de SharePoint»; se conserva la vista previa.

**Helisa**

23. *¿Se conecta con Helisa?* → Sí hay forma: Helisa tiene Conekta (integración en dos vías por servicios web) y «Enviar a Excel». Falta confirmar con Helisa el precio y si funciona con su servicio en la nube.
24. *¿Qué datos se pasarían?* → Según el módulo: artículos y proveedores hacia Control; compras recibidas y movimientos hacia Helisa; equipos y vehículos si usan activos fijos.
25. *¿Y si Helisa es «virtual por control remoto»?* → La aplicación web no puede entrar a esa pantalla. Se hace con archivos o con Conekta. Puede ser Helisa Hosting (por confirmar).

**Mantenimiento**

26. *¿Quién la mantiene y qué pasa si tú no estás?* → Hoy yo. El código está documentado (`GUIA-DE-LA-APP.md`, `SEGURIDAD.md`, `DESIGN.md`). Propongo que TI tenga acceso a las cuentas. **No prometas tiempos de soporte.**
27. *¿De quién es el código?* → **Acláralo por escrito con la empresa antes del uso real.** No inventes una respuesta.

**Si no sabes:** «Lo confirmo y les respondo». **No prometas:** fechas, precios firmes, conexión directa con Helisa, soporte permanente.

## 6. Preguntas que debes hacerles tú

**TI y Microsoft**

- ¿Cuántas de las 500 personas tienen cuenta de Microsoft de la empresa? ¿Qué plan exacto y cuántas licencias? *(myaccount.microsoft.com, Suscripciones.)*
- ¿Quién da los permisos en Entra ID y SharePoint, y en cuánto tiempo?
- ¿Usan doble verificación (MFA)?
- ¿La política permite que los datos estén en Firebase (Google)?

**Helisa**

- ¿Qué producto exacto (Norma Internacional, Cloud) y qué módulos usan?
- ¿Es Helisa Hosting? ¿Cómo entran?
- ¿Se puede sacar y meter archivos desde esa sesión?
- ¿Cuánto cuesta Conekta, qué requisitos tiene y funciona con su servicio?

**Decisión**

- ¿Quién es el responsable de la aplicación dentro de la empresa y quién crea las cuentas?
- ¿Las cuentas de GitHub, Firebase y Cloudflare irán a nombre de la empresa? ¿Quién paga y desde cuándo?
- ¿Cuántos carros hay? ¿Cuántas personas usarían la app cada día?

## 7. Lo que quedó sin verificar

- **Número de carros** y **cambios por día** reales: se miden con uso real.
- **Cloudflare Pages con repositorio privado:** no lo confirmé.
- **Libros de Excel con tablas** leídos por Microsoft Graph: probar en el piloto.
- **Helisa Hosting** (si es lo que usan) y el **precio de Conekta**.
- **Que Firebase con Microsoft limitado a una sola empresa** funcione de punta a punta: la documentación lo permite, no lo probé.
- **Las horas de trabajo:** son estimaciones del desarrollador.
- **Las fotos en SharePoint con la identidad de la aplicación:** el permiso Sites.Selected está confirmado; falta probarlo con un sitio real.
- **El valor de la hora de tu trabajo:** lo defines tú.
