# Control: de la prueba a la aplicación real

**Para:** directivos y equipo de sistemas (TI) de GEOCOL · **Fecha:** 3 de diciembre de 2026 · **Estado de la aplicación:** en prueba, con datos inventados

**Cómo leer los datos:** *confirmado* quiere decir que se verificó en un documento oficial del proveedor. *Estimado* quiere decir que es un cálculo del desarrollador. *Por confirmar* quiere decir que falta confirmarlo con TI o con el proveedor.

---

## 1. Resumen

**Control** es una aplicación web (se abre en el navegador y se puede instalar en el celular) que lleva en un solo lugar cuatro partes del trabajo: **Equipos**, **Inventario** (tres bodegas), **Vehículos** y **Reuniones con comunidades**. Cada persona ve solo lo que le corresponde según su cargo, y las reglas de seguridad las hace cumplir el servidor (el computador central donde están los datos), no solo la pantalla.

**Motivo del proyecto:** *[Jeiler: escribe aquí, en 2 o 3 frases, por qué hiciste la aplicación.]*

**Qué se necesita para pasar a la aplicación real, en corto:**

- Hacer una copia privada de la aplicación, con cuentas a nombre de la empresa.
- Cambiar cómo se leen los datos: que cada persona lea solo lo que cambió, no todo cada vez.
- Sacar las fotos de la base de datos y guardarlas en SharePoint (o en Cloudflare R2).
- Cargar los artículos, los equipos y las 500 personas.
- Probar con el sistema real durante 2 semanas con poca gente.
- Entrar con la cuenta de Microsoft de la empresa y conectar SharePoint, Teams y Helisa.

**Tiempo estimado:** de **152 a 282 horas** sin las herramientas de Microsoft, y de **216 a 388 horas** con ellas (sección 8).

**Costo mensual** con las cifras de la empresa (500 personas, 5.000 a 10.000 artículos, 1.000 a 3.500 equipos): desde **unos US$ 9 al mes (cerca de $30.000 pesos)**, y sube con la cantidad de cambios diarios en los datos (sección 7).

---

## 2. Los números con los que se calcula

| Dato | Valor |
|---|---|
| Personas usuarias | 500 |
| Artículos de inventario | 5.000 a 10.000 |
| Equipos | 1.000 a 3.500 |
| Conductores | 30 a 50 |
| Viajes por carro al día | 3 a 10, con 5 fotos de salida y 5 de llegada |

**Fotos:** cada foto pesa unos 75 KB (es el tope que ya tiene la aplicación). Son de **30 a 100 fotos por carro al día**, o sea de 2 a 7 MB por carro. El número exacto de carros **está por confirmar**; si hay un carro por conductor (30 a 50 carros), son de **2 a 11 GB al mes**.

---

## 3. Qué hay que hacer para pasar a real

| Trabajo | Qué es | Horas (estimado) |
|---|---|---|
| **Cuentas de la empresa** | Un repositorio privado (donde vive el código), un proyecto nuevo de Firebase con alertas de gasto y una cuenta de Cloudflare, todo a nombre de la empresa | 4 a 8 |
| **Copia privada** | Apagar las personas de prueba (que tienen una clave pública), pegar las reglas de seguridad y publicar los servidores de avisos | 8 a 16 |
| **App Check** | Una protección extra: solo la aplicación oficial puede hablar con la base de datos | 8 a 16 |
| **Sincronización por cambios** | Hoy la aplicación lee colecciones completas cada vez. Hay que hacer que cada persona lea solo lo que cambió desde la última vez | 40 a 70 |
| **Fotos fuera de la base de datos** | Hoy las fotos viven dentro de la base de datos. Se pasan a Cloudflare R2 o a SharePoint y en la base queda solo el enlace | 16 a 30 |
| **Guardar la app en el celular** | Que los archivos de la aplicación se guarden en el celular y avise «hay versión nueva» | 8 a 16 |
| **Carga de datos y personas** | Hoy el Excel admite 300 filas (artículos y equipos) y 200 filas (personas). Para 5.000 a 10.000 artículos y 500 personas hay que subir esos topes | 24 a 46 |
| **Pruebas con el sistema real** | Probar las reglas y cada rol con el Firebase real (hasta hoy se probó con simuladores) | 24 a 40 |
| **Piloto de 2 semanas** | Poca gente usando la aplicación de verdad y ajustes | 20 a 40 |
| **Total sin Microsoft** | | **152 a 282** |

**Por qué la sincronización por cambios es obligatoria:** sin ella, cada vez que una persona abre la aplicación (pasados 30 minutos) vuelve a leer todo, y eso se cobra (ver sección 7). Es necesaria **con o sin** Microsoft.

**Cuentas y usuarios (500 personas):**

- Los **Gerentes y Jefes** solo se crean desde la consola de Firebase.
- Las demás personas entran con una **invitación** (la Jefe sube un Excel con nombre, correo y rol) o con un **código de rol**.
- Cada persona debe **confirmar su correo** y usar una clave de 10 o más caracteres. Con Google o con la cuenta de Microsoft no hace falta esa clave.
- Cuando se use la cuenta de Microsoft, quien **no tenga cuenta de Microsoft de la empresa** (por ejemplo, conductores) entra con correo y clave.

---

## 4. Qué se usaría de Microsoft, cómo funciona y qué se necesita

| Herramienta | Qué es | Ejemplo de uso en Control |
|---|---|---|
| **Cuenta de la empresa (Entra ID)** | El sistema de cuentas de Microsoft: el correo y la clave que ya usa cada persona | La persona toca «Entrar con Microsoft» y entra con su correo de la empresa. Si TI la da de baja, ya no entra |
| **SharePoint** | Las carpetas en la nube de la empresa | La foto de un carro queda en una carpeta de la empresa; en Control solo queda el enlace |
| **Excel en SharePoint** | Un libro de Excel guardado en esas carpetas | El libro de artículos está en SharePoint y el botón «Traer el Excel» lo lee y muestra primero qué va a cambiar |
| **Teams** | El chat de la empresa | Llega un aviso al canal de Compras cuando hay una compra por autorizar |
| **Aprobaciones (Power Automate)** | Botones de «aprobar» o «rechazar» | El Gerente toca Aprobar en Teams y la decisión queda en la compra. Es una herramienta básica incluida en las licencias (confirmado) |
| **Conexión con Microsoft (Microsoft Graph)** | El «puente» que usa Control para hablar con todo lo anterior | Subir una foto a SharePoint, leer un Excel, mandar un mensaje a Teams |

**Lo que no se usa:** las partes de pago de Power Automate (como la acción «HTTP») ni Power Apps. Si se necesitaran, cuestan por persona.

### 4.1 Qué se le pide a TI

**Para entrar con la cuenta de la empresa** (los pasos de Firebase y la dirección de retorno están confirmados en la documentación de Firebase):
1. Un **registro de aplicación** en Entra ID, de «solo esta organización».
2. Entregar el **ID de la aplicación (cliente)** y el **ID del directorio (tenant)**. No son secretos.
3. Agregar la **dirección de retorno** que da Firebase: `https://NOMBRE-DEL-PROYECTO.firebaseapp.com/__/auth/handler`.
4. Crear la **clave de la aplicación** y pegarla ellos mismos en Firebase (Authentication, Sign-in method, Microsoft). Esa clave tiene fecha de vencimiento: hay que anotarla.

**Para guardar fotos y archivos en SharePoint** (confirmado en la documentación de Microsoft Graph):
1. Un **sitio de SharePoint** solo para Control, con carpetas por tipo (fotos de vehículos, recibos, actas, Excel).
2. Para la aplicación, el permiso **Sites.Selected** con aprobación de un administrador. Con este permiso la aplicación no ve ningún sitio hasta que se le da acceso a uno.
3. Un administrador de SharePoint le da a la aplicación **permiso de escritura solo en ese sitio**.
4. La clave de la aplicación se pega **directo en Cloudflare**.

**Las claves nunca van por chat, correo ni dentro del código:** se pegan directo en Firebase o en Cloudflare.

**Cómo se guardarían las fotos:** un servidor de Control (un programa pequeño en Cloudflare) las guarda en SharePoint con la identidad de la aplicación. Así las 500 personas no necesitan permiso en SharePoint; solo la aplicación.

---

## 5. Cómo dejar de «descargar el Excel y volverlo a subir»

**Hoy:** se descarga la base, se edita en Excel, se sube, la aplicación muestra qué va a agregar, cambiar o eliminar, y se guarda.

**Con SharePoint:** el libro ya está en SharePoint; se toca «Traer el Excel de SharePoint»; la aplicación muestra qué va a cambiar; se toca «Guardar». Se conserva la vista previa y se gana un solo archivo para todos.

**Requisitos:** el libro debe tener tablas con formato (por confirmar con una prueba), y TI debe dar los permisos de la sección 4.1.

**Otras opciones que se descartan por ahora:** usar Microsoft Lists como base (se limita a unos 5.000 elementos por vista, confirmado, y habría que rehacer toda la seguridad) y flujos de Power Automate con la acción «HTTP» (es de pago).

---

## 6. Cómo conectar Helisa

**Lo confirmado en documentos de Helisa** (el folleto y el manual de usuario):
- **Helisa Conekta**: es una solución que permite la **integración en dos vías** entre Helisa Norma Internacional y un software externo, por **servicios web**. Sirve para insertar y consultar datos como documentos, inventarios, pedidos y clientes, y para leer movimientos de inventario, saldos de cuentas y reportes financieros, con seguridad.
- **Helisa Hosting**: pone la licencia de Helisa **en la nube de Helisa**, para entrar desde cualquier lugar. Puede ser lo que la empresa llama «Helisa virtual por control remoto» (**por confirmar**).
- En las listas de Helisa existe la opción **«Enviar a Excel»** con clic derecho. Los usuarios también pueden sacar informes por correo electrónico.

**Tres rutas:**

1. **Conekta, la oficial:** pedirle a Helisa el precio, los requisitos y si funciona con Hosting.
2. **Por archivos:** en Helisa, «Enviar a Excel»; guardar el archivo en SharePoint; Control lo lee con vista previa.
3. **De Control a Helisa:** por Conekta, o con un archivo que Helisa pueda importar (por confirmar).

**Qué datos se podrían pasar, según el módulo que tenga la empresa:**

| Módulo de Helisa | Datos | Dirección |
|---|---|---|
| Inventarios | Lista de artículos, existencias, movimientos | Helisa a Control (lista); Control a Helisa (movimientos) |
| Contabilidad y compras | Proveedores, compras recibidas, centros de costo | Helisa a Control (proveedores); Control a Helisa (compras) |
| Activos fijos | Equipos y vehículos | En los dos sentidos |

**Regla:** cada dato tiene un solo dueño. El catálogo y el costo contable se quedan en Helisa; los pedidos, las cantidades de bodega y las autorizaciones, en Control.

**Por confirmar con Helisa:** producto exacto y módulos, precio de Conekta, si Conekta funciona en Hosting y cómo sacar archivos de la nube de Helisa.

---

## 7. Costo mensual con las cifras de la empresa

**Qué se paga** (precios confirmados en las páginas oficiales):

| Parte | Precio |
|---|---|
| **Cloudflare Workers** (los programas de avisos y de fotos) | US$ 5 al mes por cuenta; incluye 10 millones de solicitudes |
| **Cloudflare R2** (guardar fotos si no se usa SharePoint) | US$ 0,015 por GB al mes; 10 GB gratis; sin costo por descargar |
| **Firebase, lecturas de la base de datos** | US$ 0,03 por cada 100.000; 50.000 al día gratis |
| **Firebase, escrituras** | US$ 0,09 por cada 100.000; 20.000 al día gratis |
| **Firebase, cuentas (Authentication)** | Sin costo |
| **Cloudflare Pages** (donde se publica la aplicación) | Gratis; si el código es privado, por confirmar |

**Cómo se calcula:** con la sincronización por cambios, cada persona recibe una vez cada cambio. Entonces:

> **Lecturas al mes = 500 personas × cambios por día × 30**

Cada **1.000 cambios diarios** en los datos cuestan unos **US$ 4,5 al mes**. La cantidad real de cambios por día **se mide en el piloto**; por eso se muestran tres casos.

| Si hay estos cambios al día | Lecturas al mes | Firebase | **Sin** Microsoft | **Con** Microsoft |
|---|---|---|---|---|
| 1.000 | 15 millones | US$ 4 | US$ 9 a 11 (**$31.000 a $36.000**) | US$ 9 (**$30.000**) |
| 3.000 | 45 millones | US$ 13 | US$ 18 a 20 (**$61.000 a $66.000**) | US$ 18 (**$60.000**) |
| 6.000 | 90 millones | US$ 27 | US$ 32 a 34 (**$105.000 a $111.000**) | US$ 32 (**$105.000**) |

**Qué incluye cada columna:**

- **Sin Microsoft:** Cloudflare US$ 5, las fotos en Cloudflare R2 (de US$ 0,2 a 1,8 al mes al terminar el primer año) y Firebase.
- **Con Microsoft:** Cloudflare US$ 5 y Firebase. Las fotos van a SharePoint, que ya está dentro de las licencias de la empresa, y **las licencias que la empresa ya paga no se suman**.

**Notas:**

- Dólar a **$3.300 pesos**. Sin IVA. No incluye la inteligencia artificial (Gemini) ni el tiempo de nadie.
- **Carga inicial:** la primera vez que cada persona entra lee el catálogo. Una sola vez, para las 500 personas, cuesta de **US$ 0,9 a 2**.
- **Si no se hace la sincronización por cambios:** cada apertura de la aplicación pasados 30 minutos vuelve a leer todo (regla de la página oficial de facturación de Firestore). Solo con artículos y equipos, eso cuesta de **US$ 27 a 60 al mes por cada vez al día que una persona abre la aplicación**, y suma el historial de viajes, que crece cada día.
- **Cómo leerlo:** en dinero, con o sin Microsoft cuesta casi lo mismo (la diferencia es de US$ 0,2 a 1,8 al mes). Lo que cambia con Microsoft es el **orden y el control**: una sola cuenta, archivos dentro de la empresa y TI con control de quién entra.

---

## 8. Cuánto tiempo toma

| Camino | Horas (estimado) | Semanas a 40 h por semana | Semanas a 20 h por semana |
|---|---|---|---|
| Sin herramientas de Microsoft | 152 a 282 | 4 a 7 | 8 a 14 |
| Con herramientas de Microsoft | 216 a 388 | 5 a 10 | 11 a 19 |
| Con Microsoft y Helisa por archivos | 240 a 428 | 6 a 11 | 12 a 21 |

**Qué suma Microsoft:** ingreso con la cuenta de Microsoft (8 a 16 horas), las fotos a SharePoint en lugar de Cloudflare R2 (8 a 10 horas más), el botón «Traer el Excel de SharePoint» (24 a 40), informes automáticos hacia SharePoint (16 a 24) y avisos por Teams (8 a 16). Helisa por archivos suma 24 a 40 horas.

**Semanas = horas ÷ horas que se dedican por semana.** El piloto suma 2 semanas de calendario.

**Esperas de la empresa (no están en las horas):** los permisos de TI en Entra ID y SharePoint, las cuentas a nombre de la empresa y preparar los Excel de artículos, equipos y personas.

**Lo que ya está construido:** hacer la aplicación desde cero tomaría de **630 a 1.040 horas** (estimado). **Costo = horas × valor de la hora.**

---

## 9. Lo que hay que acordar

1. **¿Cuántas de las 500 personas tienen cuenta de Microsoft de la empresa?** Los planes Business de Microsoft llegan hasta 300 licencias en total (confirmado). Quien no tenga cuenta entra con correo y clave.
2. **¿Las compras se aprueban en la aplicación o en Teams?** Una sola fuente oficial, para no duplicar.
3. **¿De quién son las cuentas y quién paga?** GitHub, Firebase y Cloudflare a nombre de la empresa.
4. **¿Quién da los permisos de Entra ID y SharePoint, y cuándo?** De ahí dependen los tiempos.
5. **¿Se pide Helisa Conekta o se empieza por archivos?**
6. **¿Quién es el responsable de la aplicación y de crear las cuentas de las 500 personas?**

---

## 10. Riesgos

- **Permisos de TI:** marcan los tiempos.
- **Helisa:** lo que se pueda hacer depende del producto, de dónde funcione y de lo que ofrezca Helisa. No se promete una conexión directa.
- **Continuidad:** hoy la aplicación depende de una sola persona. Se recomienda que las cuentas queden a nombre de la empresa, con acceso para TI.
- **Estado de las pruebas:** las reglas y la aplicación se probaron con simuladores; falta el sistema real y personas reales.
- **Datos en Firebase (Google):** si la política de la empresa exige que los datos estén solo en Microsoft, habría que revisar la forma de armarla.

---

## Palabras que se usan

| Palabra | Qué significa |
|---|---|
| **Servidor** | El computador central en internet donde funcionan los programas y están los datos. |
| **Firebase** | El servicio de Google donde están las cuentas y los datos de la aplicación. |
| **Cloudflare / Workers / R2** | El servicio donde funciona la aplicación y los programas pequeños de avisos y fotos; R2 es su espacio para guardar archivos. |
| **Entra ID** | El sistema de cuentas de Microsoft (el correo y la clave de la empresa). |
| **SharePoint** | Las carpetas en la nube de la empresa, dentro de Microsoft 365. |
| **Microsoft Graph** | El puente que deja a la aplicación hablar con SharePoint, Teams y Excel. |
| **Aprobaciones** | Un botón de «aprobar» o «rechazar» que le llega a la persona por Teams. |
| **App Check** | Una protección extra que solo deja hablar con la base de datos a la aplicación oficial. |
| **Servicios web (web services)** | Una forma oficial de que un programa pida o mande datos a otro. |
| **TI** | El área de sistemas de la empresa. |
