# Automatizaciones de la app Control (Google Apps Script y n8n)

Aquí vive el **robot de automatizaciones** (`Codigo.gs`). Corre **gratis en Google** (en tu cuenta de Google de prueba), incluso cuando tu computador está apagado.

## Qué hace este robot
Todo corre en **hora de Colombia** (`America/Bogota`):

1. **Envío de correos (`enviarCorreos`, cada 5 minutos):** lee la cola `correos` de Firebase (máximo 30 por vuelta), comprueba que el destinatario sea un perfil activo, envía un correo limpio con los artículos, el total y el botón **«Revisar en la app»**, y lo marca como enviado (o error si falla 3 veces). **El correo nunca aprueba nada:** solo lleva a la app para aprobar allá.
2. **Recordatorios diarios (`recordatoriosDiarios`, 7:00 a. m., lunes a sábado):** envía **un solo correo por persona** con lo que tiene atrasado (compras por confirmar > 1 día, por autorizar > 1 día, autorizadas sin comprar > 3 días, pedidos de material sin entregar > 2 días y artículos bajos del mínimo para Bodega y Compras). Si una persona no tiene nada pendiente, no se le escribe.
3. **Resumen semanal (`resumenSemanal`, martes 3:00 p. m.):** corte miércoles–martes (igual que los informes de la app). A la Jefe y los Gerentes les manda el general de bodega, compras y todos los proyectos; a cada coordinador de proyecto, **solo sus proyectos**.
4. **Alerta de presupuesto (`alertaPresupuesto`, todos los días a las 8:00 a. m.):** avisa al coordinador, a la Jefe y al Gerente general cuando un proyecto llega al **80 %** o al **100 %** de su presupuesto, sin repetir el mismo aviso.
5. **Copia a Google Sheets (`copiarASheets`, cada hora):** copia 11 pestañas (Proyectos, Artículos, Movimientos, Pedidos por línea, Compras por línea, Equipos, Actas, Carros, Novedades, Tanqueos y Reuniones) con fechas en hora de Colombia y **sin cédulas, firmas, fotos ni tokens**. Además deja una fila en la pestaña **Registro** y guarda una copia diaria **«Historial AAAA-MM-DD»** en Drive (conserva los últimos 30 días).

---

## Paso a paso para prenderlo (sin claves en el código)

### Paso 1. Publicar las reglas de Firestore
1. Abre la consola de Firebase (`console.firebase.google.com`) y entra al proyecto de la demo (`fir-app-control-d8494`).
2. Ve a **Firestore Database → Rules (Reglas)**.
3. Pega el contenido completo de `firestore.rules` del repositorio y toca **Publish (Publicar)**.

### Paso 2. Crear la cuenta robot en Firebase Authentication
1. En Firebase, ve a **Authentication (Autenticación) → Users (Usuarios)**.
2. Toca **Add user (Agregar usuario)**.
3. Escribe:
   - **Email (Correo):** `robot.automatizaciones@example.com`
   - **Password (Contraseña):** inventa una clave larga y segura (mínimo 16 caracteres) y guárdala en un lugar seguro. **Nunca** la escribas en archivos del proyecto ni en GitHub.
4. Toca **Add user (Agregar usuario)**.
5. En la fila del usuario nuevo, copia su **User UID (UID del usuario)**.

### Paso 3. Guardar el UID del robot en Firestore (`ajustes/automatizaciones`)
Esto garantiza que nadie pueda hacerse pasar por el robot aunque intente registrarse con ese correo.
1. Ve a **Firestore Database → Data (Datos)**.
2. Abre la colección **`ajustes`** (si no existe, toca **Start collection (Iniciar colección)** y llámala `ajustes`).
3. Crea un documento con **Document ID (ID del documento):** `automatizaciones`.
4. Agrega un solo campo:
   - **Field (Campo):** `uid`
   - **Type (Tipo):** `string` (texto)
   - **Value (Valor):** pega el **User UID** que copiaste en el Paso 2.
5. Toca **Save (Guardar)**.

### Paso 4. Crear el Google Sheets de respaldo
1. Entra con tu **cuenta de Google de prueba** a `sheets.google.com`.
2. Crea una hoja de cálculo vacía (por ejemplo, llámala `Control - Base de datos`).
3. Mira la dirección web del navegador:
   `https://docs.google.com/spreadsheets/d/ESTE_TEXTO_ES_EL_ID/edit`
4. Copia solo la parte entre `/d/` y `/edit`. Ese es tu `SHEET_ID`.

### Paso 5. Crear el proyecto en Google Apps Script y pegar `Codigo.gs`
1. Con esa misma cuenta de Google de prueba, entra a `script.google.com`.
2. Toca **New project (Nuevo proyecto)** y ponle un nombre (por ejemplo `Control - Automatizaciones`).
3. Borra el texto de ejemplo que viene en `Código.gs` (`Code.gs`).
4. Abre el archivo `automatizaciones/Codigo.gs` de este repositorio, copia todo y pégalo ahí.
5. Toca el icono de guardar (o `Ctrl + S`).

### Paso 6. Configurar las Propiedades del script
1. En el menú izquierdo de Apps Script, toca **Project Settings (Configuración del proyecto)** (el icono de engranaje).
2. Baja hasta **Script Properties (Propiedades del script)** y toca **Add script property (Agregar propiedad del script)** por cada una de estas propiedades:

| Propiedad | Obligatoria | Qué escribir ahí |
|---|---|---|
| `CORREO_ROBOT` | Sí | `robot.automatizaciones@example.com` |
| `CLAVE_ROBOT` | Sí | La contraseña que inventaste en el Paso 2 |
| `API_KEY_FIREBASE` | Sí | La clave web pública `apiKey` que está en `config.js` |
| `PROYECTO` | Sí | ID del proyecto Firebase (en la demo: `fir-app-control-d8494`) |
| `URL_APP` | Sí | Dirección web donde está publicada la app (ej. `https://tu-usuario.github.io/demo-app-control/`) |
| `SHEET_ID` | Sí | El ID del Google Sheets que copiaste en el Paso 4 |
| `DESTINO_PRUEBA` | Recomendada en la demo | Tu correo real de pruebas. Mientras esté puesto, **todos** los correos (incluidos los `@example.com`) se desvían a esa dirección y añaden `(Para: correo-original)` en el asunto. Cuando pases a uso real, déjala vacía. |
| `REMITENTE_NOMBRE` | Opcional | Nombre visible del remitente (por defecto `Control`) |
| `CARPETA_HISTORIAL_ID` | Opcional | ID de una carpeta de Google Drive para las copias diarias `Historial AAAA-MM-DD`. Si lo dejas vacío, el script crea sola la carpeta `Control - Historial`. |

3. Toca **Save script properties (Guardar propiedades del script)**.

### Paso 7. Probar y prender los activadores
1. Vuelve a **Editor** (icono `< >`) en Apps Script.
2. Arriba, en la lista de funciones junto a **Run (Ejecutar)**, elige **`probarTodo`** y toca **Run (Ejecutar)**.
3. La primera vez Google te pedirá permisos: toca **Review permissions (Revisar permisos)** → elige tu cuenta → **Advanced (Configuración avanzada)** → **Go to ... (Ir a ...)** → **Allow (Permitir)**.
4. Mira el **Execution log (Registro de ejecución)** abajo: debe decir que las propiedades obligatorias están completas, que Firebase respondió y que abrió tu Google Sheets. Si falta algo, te lo dirá en español.
5. Cuando `probarTodo` salga bien, elige **`instalar`** arriba y toca **Run (Ejecutar)**. Eso crea los 5 activadores automáticos en hora de Colombia.
6. Cuando corra al menos una función, en la pantalla **Inicio** de la Jefe y del Administrador aparecerá la tarjeta **«Automatizaciones»** con el estado en vivo.

---

## Cómo apagarlo
Si quieres detener todos los envíos y copias automáticas:
1. Abre el proyecto en `script.google.com`.
2. Arriba elige **`desinstalar`** y toca **Run (Ejecutar)**.
3. También puedes verificar en el menú izquierdo **Triggers (Activadores)** (icono de reloj) que la lista quede vacía.

Para volverlo a prender, vuelve a correr **`instalar`**.

---

## Flujo de n8n (laboratorio en tu PC, opcional)
El archivo `automatizaciones/n8n/resumen-telegram.json` es un flujo de laboratorio que lee las pestañas **Proyectos** y **Compras por línea** del Google Sheets y te manda un resumen corto por Telegram. No trae claves ni tokens dentro del JSON.

Cómo importarlo en tu n8n local:
1. Abre n8n y crea un flujo nuevo (**Add workflow / Nuevo flujo**).
2. Toca el menú de tres puntos arriba a la derecha → **Import from File (Importar desde archivo)** y elige `automatizaciones/n8n/resumen-telegram.json`.
3. Abre los dos nodos **«Leer pestaña Proyectos»** y **«Leer pestaña Compras por línea»** y selecciona tu credencial de **Google Sheets**.
4. Abre el nodo **«Enviar resumen por Telegram»** y selecciona tu credencial de tu **bot de Telegram**.
5. Configura los dos datos que lee el flujo:
   - Abre el nodo **«Ajustes (pon tus datos aquí)»** y cambia los dos textos de ejemplo: `sheetId` = el ID del Google Sheets (lo que va entre `/d/` y `/edit` en su dirección) y `chatId` = tu chat ID de Telegram. (El n8n gratis de este PC no tiene «Variables», por eso los datos van en ese nodo.)
6. Toca **Test workflow (Probar flujo)** para recibir un resumen inmediato sin esperar al martes.
