# Automatizaciones de la app Control (n8n local y plan B en Apps Script)

Para la app real hay otra copia de estos flujos con la marca «Control REAL». Ver `LEEME-REAL.md` en la carpeta de la app real.

El motor principal de las automatizaciones es **n8n local** instalado en este computador (`http://localhost:5678`, hora `America/Bogota`). Como **plan B** (apagado por defecto) queda el script de Google Apps Script (`automatizaciones/Codigo.gs`) por si algún día prefieres correrlo en Google sin prender el PC.

## Qué hace cada flujo (7 flujos en n8n)
Todo corre en **hora de Colombia** (`America/Bogota`) entrando a Firebase con la cuenta robot propia (`robot.automatizaciones@example.com`, atada a su UID en `ajustes/automatizaciones`):

1. **«Control · Correos de la app» (`control-correos.json`, cada 2 minutos):** lee la cola `correos` pendiente (máximo 30 por vuelta), comprueba que el destinatario sea un perfil activo (o persona de prueba si están activas), envía un correo HTML limpio con botón **«Revisar en la app»** y marca `enviado` o `error` (reintenta hasta 3 veces). **El correo nunca aprueba nada:** solo lleva a la app.
2. **«Control · Recordatorios diarios» (`control-recordatorios.json`, 7:00 a. m., lunes a sábado):** envía **un solo correo por persona** con sus pendientes atrasados (compras por confirmar > 1 día, por autorizar > 1 día, autorizadas sin comprar > 3 días, pedidos sin entregar > 2 días y artículos bajos del mínimo para Bodega y Compras). En domingo nunca envía.
3. **«Control · Resumen semanal» (`control-resumen-semanal.json`, martes 3:00 p. m.):** corte miércoles–martes (igual que los informes de la app). A la Jefe y los Gerentes les manda el general y todos los proyectos; a cada coordinador de proyecto, **solo sus proyectos**.
4. **«Control · Alerta de presupuesto» (`control-alerta-presupuesto.json`, 8:00 a. m. diario):** avisa al coordinador del proyecto, a la Jefe y al Gerente general cuando un proyecto llega al **80 %** o al **100 %** de su presupuesto, sin repetir el mismo aviso (queda guardado en la colección `alertas`).
5. **«Control · Copia a Google Sheets» (`control-copiar-sheets.json`, cada hora):** actualiza 11 pestañas (Proyectos, Artículos, Movimientos, Pedidos por línea, Compras por línea, Equipos, Actas, Carros, Novedades, Tanqueos y Reuniones) con fechas en hora de Colombia y **sin cédulas, firmas, fotos ni tokens**, añade fila en **Registro** y guarda una copia diaria **«Historial AAAA-MM-DD»** en Drive (conserva los últimos 30 días).
6. **«Control · Archivar fotos»** (`control-archivar-fotos.json`) corre a las 2 a. m. si el PC está encendido. Se entrega apagado. Es exclusivo de n8n y se configura aparte de los cinco flujos habituales.
7. **«Control · Alerta de fallas»** (`control-alerta-fallas.json`) avisa al correo de soporte cuando falla una ejecución automática de Control. Envía como máximo una alerta por flujo cada hora.

### Activar Alerta de fallas

1. Actualiza los flujos de Control con los JSON de esta carpeta e importa «Control · Alerta de fallas» del mismo proveedor. En **Ajustes (pon tus datos aquí)**, escribe un solo correo técnico en `correoAlertas`. Si el campo está vacío, la alerta queda apagada.
2. Selecciona **Control · Robot de Firebase** en **Entrar como robot**. En **Enviar alerta**, selecciona la misma credencial de **Gmail** o **Microsoft Outlook** que usan los demás flujos. Guarda y pulsa **Publish** (Publicar) en tu n8n local, o **Active** (Activo) si tu versión muestra ese interruptor.
3. Abre cada flujo de Control que quieras vigilar, incluido el de Telegram si lo usas en la demo. En **Settings** (Ajustes) → **Error workflow** (Flujo de errores), selecciona «Control · Alerta de fallas» y aplica los cambios en el flujo. Si n8n lanza el disparador para la propia alerta, el flujo lo descarta antes de enviar.
4. Para comprobarlo, provoca un fallo en una **ejecución automática de prueba**. Una ejecución manual no dispara la alerta. Comprueba el correo y provoca otro fallo del mismo flujo dentro de la hora para verificar el límite. La reserva se guarda antes del envío y se conserva si el proveedor rechaza el correo.

### Qué hacer cuando llega una alerta

- **Por correo.** Abre **Executions** (Ejecuciones) en n8n y busca el flujo y la hora del correo. Revisa el nodo cuyo paso falló, corrige la causa y comprueba la siguiente ejecución. El correo lleva solo el nombre del flujo, la hora en Colombia y un extracto técnico del error cuando se puede compartir sin datos de la operación.
- **En Inicio o en la campana.** La Jefe y el Administrador ven «Avisos detenidos» si la última corrida de Correos de la app supera 30 minutos, de lunes a sábado entre 6:00 y antes de las 20:00 en Colombia. Revisa que el PC y n8n estén prendidos y que «Control · Correos de la app» esté activo. Si necesitas ajustar los 30 minutos, cambia `MINUTOS_SIN_CORREOS` en `app.js`.
- La alerta por correo necesita n8n, el acceso del robot a Firebase y el proveedor de correo. Si el PC se apagó, la tarjeta y la campana de la app muestran el atraso durante el horario indicado.

### Archivar fotos de Vehículos en OneDrive empresarial

**Antes de activar**, TI debe preparar una cuenta dedicada de Microsoft 365, con OneDrive empresarial habilitado y espacio suficiente. Crear allí la carpeta privada `Control/Vehiculos`. Dar lectura al grupo autorizado y escritura solo a la cuenta de archivo. Mantener la cuenta, las rutas, el respaldo y la retención aunque cambie el personal. Evitar vínculos públicos. No ejecutar dos copias del flujo a la vez.

- En n8n, crear **Control · Microsoft OneDrive** (Microsoft OneDrive OAuth2 API) y autorizar acceso delegado de lectura y escritura de archivos en Graph, por ejemplo `Files.ReadWrite`. TI debe revisar los permisos que realmente solicita la credencial. El flujo usa `/me/drive`. Si TI exige `Sites.Selected` en una biblioteca de SharePoint, hace falta adaptar el destino y la autenticación antes de usarlo.
- Usar también **Control · Robot de Firebase**. Aplicar las reglas revisadas antes de probar. El robot ya leía novedades y tanqueos. Ahora puede consultar entregas en páginas de hasta ocho. Puede recorrer todas las sedes y ver documentos completos, incluidos conductores, fotos y ubicaciones. Limitar el acceso a n8n, sus credenciales y ejecuciones. Las reglas validan el cambio de formato. Solo n8n puede comprobar el contenido en Microsoft.
- Importar este JSON sin activarlo. En **Ajustes** escribir en `raizFotos` la ruta existente relativa a OneDrive, sin barras al comienzo ni al final. Usar letras sin tildes, números, espacios internos, guiones o guiones bajos. `diasFotos` vale 60 como mínimo. Cuenta desde `servidorEn` o, si falta, `fecha`. Una fecha sin hora se interpreta como medianoche de Bogotá.

**Prueba con una sola foto**

1. En la demo respaldada escoger un tanqueo o novedad inventado con JPEG de más de 60 días. Anotar su placa, fecha e ID. Poner en `registroPrueba` la ruta exacta, por ejemplo `tanqueos/ta-123`. Dejar el flujo inactivo y poner `activarArchivo` en verdadero. La prueba manual sí convierte esa foto si verifica la copia.
2. Ejecutar manualmente. Comprobar en OneDrive la carpeta `Control/Vehiculos/ABC 123/2026-01-01_tanqueo_ta-123/foto-1.jpg` con los datos elegidos. Verificar la referencia en Firestore y abrirla desde Control con una cuenta autorizada. Una cuenta sin permiso debe quedar fuera. No se descarga nada en Control. Revisar **Inicio → Automatizaciones**.
3. Repetir con el mismo ID y comprobar que no se duplica. Si ya estaba archivada, la prueba informa que no hubo candidato mediante un error. Para operar, limpiar `registroPrueba`, conservar `activarArchivo` en verdadero y activar el horario solo tras la revisión de TI.

La carpeta permite buscar por placa, día de Bogotá, tipo e ID sin otra hoja. Salida y llegada guardan `frente.jpg`, `atras.jpg`, `izquierda.jpg`, `derecha.jpg` y `llantas.jpg`. Las novedades y los tanqueos usan `foto-1.jpg`. Si el archivo existe, se reutiliza solo si coincide. n8n descarga y compara todos los bytes antes de cambiar un registro completo, condicionado a su versión. Ante una diferencia, revisar la copia con TI. No sobrescribirla. Si se interrumpe, se conservan las copias y cada registro ya convertido. Los demás vuelven a ser candidatos en la próxima revisión.

Cada ejecución recorre hasta 3.000 documentos por colección y convierte hasta 25 entregas, 8 novedades y 8 tanqueos. Se revisan los 1.800 ID mayores (la app genera ID con la hora) y se continúa el historial anterior por turnos de hasta 1.200. Cuando hay más de 3.000, un registro antiguo puede tardar varios turnos en volver a revisarse. Reservar margen para las lecturas de las reglas y los demás usuarios y flujos. En `estado/automatizaciones.corridas.archivarFotos` quedan el punto de continuación, conteos, errores, bytes JPEG, ahorro aproximado descontando las referencias y caracteres de fotos restantes (un byte por carácter ASCII). La tarjeta muestra MiB y avisa si la medición fue parcial. No incluye índices, metadatos ni otros módulos. Vigilar el espacio en Firebase desde el primer día. Las facturas y cotizaciones de Compras, firmas de Equipos y fotos de actas de reuniones también ocupan espacio. La cédula de Equipos es texto. Su archivo requiere una política aparte.


### ¿Qué pasa si el computador estuvo apagado?
- **Correos de la app:** al volver n8n, cada turno de 2 minutos retoma la cola por lotes. Los destinatarios guardados en `destinosEnviados` se omiten. Si el PC se apaga justo entre el envío y su confirmación en Firebase, ese envío podría salir de nuevo.
- **Recordatorios diarios, Resumen semanal y Alerta de presupuesto:** al arrancar n8n (y en su repaso horario) revisan `estado/automatizaciones`. Si les tocaba correr hoy y todavía no han corrido, **corren una sola vez** y guardan la marca del día para no repetirse aunque reinicies el PC.
- **Copia a Google Sheets:** corre cada hora y crea la copia diaria **«Historial AAAA-MM-DD»** solo si no existe todavía la de hoy.
- **Errores:** si algún paso falla, cada flujo deja el motivo en `estado/automatizaciones` para que salga en la tarjeta **«Automatizaciones»** de Inicio (Jefe y Administrador).

---

## Paso a paso para prenderlo en n8n (sin claves en el código)

### Paso 1. Publicar las reglas de Firestore
1. Abre la consola de Firebase (`console.firebase.google.com`) y entra al proyecto de la demo (`fir-app-control-d8494`).
2. Ve a **Firestore Database → Rules (Reglas)**.
3. Pega el contenido completo de `firestore.rules` del repositorio y toca **Publish (Publicar)**.

### Paso 2. Crear la cuenta robot y guardar su UID en `ajustes/automatizaciones`
1. En Firebase, ve a **Authentication (Autenticación) → Users (Usuarios)** y toca **Add user (Agregar usuario)**.
2. Escribe:
   - **Email (Correo):** `robot.automatizaciones@example.com`
   - **Password (Contraseña):** inventa una clave larga y segura (mínimo 16 caracteres) y guárdala en un lugar seguro. **Nunca** la escribas en archivos del proyecto ni en GitHub.
3. Toca **Add user (Agregar usuario)** y copia su **User UID (UID del usuario)**.
4. Ve a **Firestore Database → Data (Datos)** → colección **`ajustes`** (si no existe, toca **Start collection / Iniciar colección** y llámala `ajustes`).
5. Crea un documento con **Document ID (ID del documento):** `automatizaciones` y un solo campo:
   - **Field (Campo):** `uid` · **Type (Tipo):** `string` (texto) · **Value (Valor):** pega el **User UID**.
6. Toca **Save (Guardar)**.

### Paso 3. Preparar permisos de Google en Google Cloud Console (gratis)
Haz esto con tu **cuenta de Google de prueba** para Sheets y Drive, y para el correo si usas Gmail.
1. Entra a `console.cloud.google.com` y selecciona el proyecto de la demo (o crea uno nuevo gratis, por ejemplo `control-n8n`).
2. En el menú izquierdo ve a **APIs & Services (APIs y servicios) → Library (Biblioteca)** y activa estas APIs (busca cada una y toca **Enable / Habilitar**).
   - **Gmail API**, si elegiste Gmail.
   - **Google Sheets API**
   - **Google Drive API**
3. Ve a **APIs & Services → OAuth consent screen (Pantalla de consentimiento de OAuth)** (en Google Cloud nuevo aparece como **Google Auth Platform → Audience / Público**):
   - Elige tipo **External (Externo)**, pon el nombre de la app (por ejemplo `Control n8n`) y tu correo de contacto.
   - **MUY IMPORTANTE — Publicar en producción:** en **Publishing status (Estado de publicación)** toca **Publish App (Publicar aplicación)** y confirma.
     > **Por qué es obligatorio:** si la dejas en **Testing (En pruebas)**, Google corta el permiso automáticamente cada **7 días** y n8n deja de enviar correos y de copiar a Sheets hasta que vuelvas a iniciar sesión. Al publicarla en producción (para uso tuyo con tu propia cuenta, aunque salga el aviso de «app no verificada» la primera vez que inicias sesión), el permiso no se vence a los 7 días.
4. Ve a **APIs & Services → Credentials (Credenciales)** (o **Clients / Clientes**) → **Create Credentials (Crear credenciales) → OAuth client ID (ID de cliente de OAuth)**:
   - **Application type (Tipo de aplicación):** **Web application (Aplicación web)**.
   - **Name (Nombre):** `n8n local Control`.
   - En **Authorized redirect URIs (URIs de redireccionamiento autorizados)** toca **Add URI (Agregar URI)** y pega exactamente la dirección que muestra n8n:
     ```
     http://localhost:5678/rest/oauth2-credential/callback
     ```
   - Toca **Create (Crear)** y copia el **Client ID (ID de cliente)** y el **Client Secret (Secreto del cliente)** (guárdalos en un lugar seguro; nunca van en el código).

### Paso 4. Crear las 4 credenciales en n8n (nombres EXACTOS)
Abre tu n8n local en `http://localhost:5678`, ve al menú izquierdo **Credentials (Credenciales)** y crea estas **4 credenciales** respetando el nombre letra por letra:

1. **`Control · Robot de Firebase`**
   - Tipo: **Custom Auth** (búscala como `Custom Auth`).
   - En el cuadro de JSON pega exactamente esto (cambiando solo la contraseña por la que inventaste en el Paso 2):
     ```json
     {
       "body": {
         "email": "robot.automatizaciones@example.com",
         "password": "PEGA_AQUI_LA_CLAVE_DEL_ROBOT",
         "returnSecureToken": true
       }
     }
     ```
   - Guarda (**Save / Guardar**).

2. **`Control · Gmail`**, si elegiste Gmail. Para Outlook, sigue la sección **Enviar con Microsoft 365 (Outlook)**.
   - Tipo: **Gmail OAuth2 API**.
   - Pega el **Client ID** y el **Client Secret** del Paso 3.
   - Toca **Sign in with Google (Iniciar sesión con Google)** → elige tu cuenta de pruebas → si sale la pantalla «Google hasn't verified this app (Google no verificó esta app)», toca **Advanced (Configuración avanzada) → Go to ... (Ir a ...)** → **Allow (Permitir)**.
   - Guarda.

3. **`Control · Google Sheets`**
   - Tipo: **Google Sheets OAuth2 API**.
   - Pega el mismo **Client ID** y **Client Secret** del Paso 3, inicia sesión con Google y guarda.

4. **`Control · Google Drive`**
   - Tipo: **Google Drive OAuth2 API**.
   - Pega el mismo **Client ID** y **Client Secret** del Paso 3, inicia sesión con Google y guarda.

### Paso 5. Crear el Google Sheets e importar los flujos
1. Entra a `sheets.google.com` con tu cuenta de prueba y crea una hoja de cálculo vacía (por ejemplo `Control - Base de datos`).
2. Copia el ID de su dirección web (`https://docs.google.com/spreadsheets/d/ESTE_ES_EL_ID/edit`).
3. **Importar los flujos:** ya están importados en tu n8n desde el 16-dic-2026 (6 flujos «Control · …», apagados hasta que tengan sus credenciales). Si algún día necesitas importarlos a mano:
   - En n8n toca **Add workflow (Nuevo flujo)** → menú de tres puntos arriba a la derecha → **Import from File (Importar desde archivo)**.
   - Repite para los 5 archivos de `automatizaciones/n8n/`:
     - `control-correos.json`
     - `control-recordatorios.json`
     - `control-resumen-semanal.json`
     - `control-alerta-presupuesto.json`
     - `control-copiar-sheets.json`
4. En cada flujo, abre el nodo **«Ajustes (pon tus datos aquí)»** y revisa sus campos:

| Campo | Qué poner |
|---|---|
| `urlApp` | Dirección donde está publicada la app (por defecto la demo en GitHub Pages) |
| `proyecto` | ID del proyecto Firebase (en la demo: `fir-app-control-d8494`) |
| `apiKeyPublica` | La clave web pública `apiKey` de `config.js` (ya viene puesta) |
| `sheetId` | **Obligatorio en «Copia a Google Sheets»:** pega el ID de tu hoja de cálculo |
| `destinoPrueba` | **Recomendado en la demo:** tu correo real de pruebas. Mientras esté puesto, **todos** los correos (incluidos los `@example.com`) se desvían ahí y agregan `(Para: correo-original)` en el asunto. En uso real déjalo vacío |
| `remitente` | Nombre visible en Gmail. Se genera desde `window.N8N_REMITENTE` en `config.js` (por defecto `Control`) |
| `teamsWebhook` | Solo en **Correos de la app**. Vacío deja Teams apagado |
| `carpetaHistorialId` | *(Solo en «Copia a Google Sheets», opcional)* ID de una carpeta de Drive para los archivos `Historial AAAA-MM-DD`; si va vacío se crea sola `Control - Historial` |

5. **Conectar las credenciales a los flujos.** Abre cada nodo de envío y selecciona la credencial del proveedor elegido. En los nodos HTTP del robot, Sheets y Drive, selecciona la credencial indicada en el Paso 4.

### Paso 6. Probar con el disparador manual
1. Abre **«Control · Correos de la app»** y toca **Test workflow (Probar flujo)** (disparador **«Probar manualmente»**). Debe terminar en verde sin errores.
2. Haz lo mismo con **«Control · Copia a Google Sheets»**: revisa que aparezcan las 11 pestañas + **Registro** en tu Google Sheets y la copia `Historial AAAA-MM-DD` en Drive.
3. Prueba **Recordatorios diarios**, **Resumen semanal** y **Alerta de presupuesto** (con `destinoPrueba` puesto para que los correos lleguen solo a tu buzón).
4. Abre la app como **Jefe** o **Administrador**: en **Inicio** debe aparecer la tarjeta **«Automatizaciones»** con estado **Conectado** y la hora de cada corrida.

### Paso 7. Activar (o apagar) los flujos
- Para **activar**: en cada uno de los 5 flujos, enciende el interruptor **Active (Activo)** arriba a la derecha.
- Para **apagar**: apaga ese mismo interruptor en los flujos que quieras detener.
- *(Para mantenimiento de código)* Si cambias algo en `automatizaciones/n8n/logica.js`, vuelve a generar los 6 JSON corriendo en PowerShell 7:
  ```powershell
  node automatizaciones/n8n/armar.mjs
  ```

---

## Enviar con Microsoft 365 (Outlook)

1. TI registra una aplicación web en **Microsoft Entra** con el permiso **delegado** `Mail.Send` de Microsoft Graph y la dirección de retorno `http://localhost:5678/rest/oauth2-credential/callback`.
2. Crea en n8n la credencial **`Control · Microsoft Outlook`** de tipo **Microsoft Outlook OAuth2 API** con el ID y el secreto de la aplicación. Si la credencial ofrece **Custom Scopes**, usa `openid offline_access Mail.Send` para el envío. Conecta la cuenta del buzón institucional. TI configura en Microsoft 365 el nombre visible de ese buzón. [Credenciales Microsoft en n8n](https://docs.n8n.io/integrations/builtin/credentials/microsoft/)
3. En `config.js`, pon `window.N8N_CORREO = 'outlook';` y corre `node automatizaciones/n8n/armar.mjs`. Para una sola generación en PowerShell 7, usa el comando siguiente. Al importar, asigna la credencial a cada nodo de envío. La copia a Sheets sigue usando sus credenciales de Google.

   ```powershell
   pwsh -NoProfile -Command '$env:CORREO_N8N = "outlook"; node automatizaciones/n8n/armar.mjs'
   ```

Si TI prefiere una aplicación sin usuario, puede usar **Microsoft Entra Service Principal** con el permiso de aplicación `Mail.Send` y el correo institucional en el campo `mailbox` de cada nodo Outlook. Esta modalidad requiere que TI configure los permisos y el acceso al buzón. [Credencial de aplicación en n8n](https://docs.n8n.io/integrations/builtin/credentials/microsoftentraserviceprincipal/)

## Aviso a Teams (opcional)

1. En un **canal privado** con acceso para quienes revisan compras, abre **Workflows** y elige **Post to a channel when a webhook request is received**. Para usarlo sin credencial en n8n, el disparador debe permitir **Anyone (Cualquiera)**. Guarda la URL en privado, porque quien la tenga puede llamar al flujo. [Crear un webhook en Teams](https://learn.microsoft.com/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook)
2. En n8n, abre **Correos de la app → Ajustes (pon tus datos aquí)** y pega la URL en `teamsWebhook`. Pégala solo en n8n. Para apagar el aviso, vacía el campo.
3. Teams muestra la compra, el valor, el solicitante y el enlace **Revisar en la app** después de completar el envío del correo de autorización o de gerencia. La decisión se toma en la app. Si falla el aviso, revisa **Executions → Registrar fallo de Teams** en n8n.

---

## Flujo extra de laboratorio (resumen por Telegram)
El archivo `automatizaciones/n8n/resumen-telegram.json` lee las pestañas **Proyectos** y **Compras por línea** del Google Sheets y te manda un resumen corto por Telegram. No trae claves ni tokens dentro del JSON.
1. Impórtalo en n8n (**Import from File / Importar desde archivo**).
2. Selecciona tus credenciales de **Google Sheets** (`Control · Google Sheets`) y de tu **bot de Telegram**.
3. Abre **«Ajustes (pon tus datos aquí)»** y pega `sheetId` y `chatId`.
4. Toca **Test workflow (Probar flujo)** para probarlo.

---

## Plan B: Google Apps Script (apagado por defecto)

Si algún día necesitas que las automatizaciones corran sin depender de tu computador (100 % en Google, gratis), el archivo `automatizaciones/Codigo.gs` tiene la misma lógica lista para usar. **No actives n8n y Apps Script al mismo tiempo** para no enviar correos duplicados.

### Cómo prender el plan B
1. Haz los **Pasos 1 y 2** de arriba (reglas de Firestore, cuenta robot y UID en `ajustes/automatizaciones`) y crea el Google Sheets (`SHEET_ID`).
2. Entra a `script.google.com` con tu cuenta de Google de prueba → **New project (Nuevo proyecto)** → borra el código de ejemplo y pega el contenido completo de `automatizaciones/Codigo.gs`. Guarda (`Ctrl + S`).
3. Ve a **Project Settings (Configuración del proyecto) → Script Properties (Propiedades del script)** y agrega:

| Propiedad | Obligatoria | Qué escribir ahí |
|---|---|---|
| `CORREO_ROBOT` | Sí | `robot.automatizaciones@example.com` |
| `CLAVE_ROBOT` | Sí | La contraseña del robot del Paso 2 |
| `API_KEY_FIREBASE` | Sí | La `apiKey` pública de `config.js` |
| `PROYECTO` | Sí | `fir-app-control-d8494` |
| `URL_APP` | Sí | Dirección web de la app |
| `SHEET_ID` | Sí | El ID del Google Sheets |
| `DESTINO_PRUEBA` | Recomendada en la demo | Tu correo real de pruebas (vacío en uso real) |
| `REMITENTE_NOMBRE` | Opcional | Por defecto `Control` |
| `CARPETA_HISTORIAL_ID` | Opcional | ID de carpeta en Drive (si va vacío crea `Control - Historial`) |

4. Vuelve a **Editor**, elige **`probarTodo`** y toca **Run (Ejecutar)** (acepta los permisos de Google la primera vez). Revisa el **Execution log (Registro de ejecución)**.
5. Cuando salga todo bien, elige **`instalar`** y toca **Run (Ejecutar)** para crear los 5 activadores en hora de Colombia.

### Cómo apagar el plan B
En `script.google.com`, elige **`desinstalar`** y toca **Run (Ejecutar)** (verifica en **Triggers / Activadores** que la lista quede vacía).
