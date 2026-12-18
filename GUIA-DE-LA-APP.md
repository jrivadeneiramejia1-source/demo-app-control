# Guía completa de la app «Control»
*(para Jeiler, escrita el 21 de noviembre de 2026 y puesta al día el 14 de diciembre de 2026. Todo en un solo lugar.)*

Esta guía explica **cómo entra cada persona, quién invita a quién, qué hace cada rol en cada pestaña y qué tiene permitido o prohibido**. Está escrita en palabras simples. Si algo no se entiende, dímelo y lo explico mejor.

Esta guía describe la copia del proyecto. Para activar el retiro deben actualizarse la app, las reglas de Firestore y los flujos de n8n juntos.

## Qué hace la versión mínima y qué no

En **Personas y permisos**, el Administrador con cuenta propia elige **Retirar**, indica el número de caso y un motivo breve y escribe **RETIRAR**. Evita datos sensibles en el motivo. Para una ausencia temporal usa **Pausar**. El retiro es definitivo en la app. Para regresar se necesita una cuenta nueva con otro correo. Las cuentas de Dirección y de Administración se gestionan en consola.

La app bloquea el perfil, lo excluye de las plantillas, cancela la invitación pendiente y asigna un consecutivo como **Persona retirada #3**. Todo se guarda junto con la auditoría. Si dos administradores usan el mismo número al tiempo, uno debe revisar el perfil y reintentar. El historial de la persona permite al Administrador recuperar el caso y estos pasos.

1. En Firebase abre **Authentication → Users**, busca el correo y comprueba el UID (identificador de la cuenta).
2. Elige **⋮ → Disable account**, confirma y verifica la baja. La app no deshabilita Authentication ni cierra sesiones por sí sola. Las reglas ya impiden leer los datos en el servidor. Comprueba la salida en los dispositivos disponibles.
3. Si hay avisos al celular, retira en Cloudflare las suscripciones de **AVISOS** que empiezan por `u:<uid>:` en todos los dispositivos.

Solo el Administrador y la Jefe con cuenta propia pueden leer `retiros/<uid>`, con identidad, rol, fecha, responsable, caso y motivo. En el detalle de compras y pedidos pueden consultar el nombre original. Las cuentas activas y el robot pueden leer `aliasRetiros/<uid>` con el alias y el correo en minúscula. El correo queda disponible técnicamente aunque se oculte en pantalla. El índice privado `correosRetirados` impide reutilizarlo.

**Alcance para jurídica.** La app y los flujos nuevos de n8n sustituyen los datos vinculados por UID o correo. Un nombre suelto, texto libre, firma, foto o sello puede seguir identificando a alguien. No se compara por nombre porque hay homónimos. Los documentos históricos se conservan íntegros. Quien tenga permiso para leerlos podría ver los datos originales por fuera de la pantalla. No se modifican copias antiguas de Drive, exportaciones previas, datos ya descargados ni correos enviados. El retiro no equivale a una eliminación de datos. Jurídica debe definir plazos y tratamiento de las excepciones.


---

## Índice
1. [Qué es la app y de qué partes se compone](#1-qué-es-la-app-y-de-qué-partes-se-compone)
2. [Palabras que se usan (glosario)](#2-palabras-que-se-usan-glosario)
3. [Cómo se entra a la app](#3-cómo-se-entra-a-la-app)
4. [La Jefe: de cero a cien](#4-la-jefe-de-cero-a-cien)
5. [Los Gerentes: cómo entran y qué hacen](#5-los-gerentes-cómo-entran-y-qué-hacen)
6. [Cómo entra la gente normal (invitación y códigos)](#6-cómo-entra-la-gente-normal-invitación-y-códigos)
7. [Las pantallas de la app (lo que se ve)](#7-las-pantallas-de-la-app-lo-que-se-ve)
8. [Inventario a fondo (compras, bodega, pedidos)](#8-inventario-a-fondo-compras-bodega-pedidos)
9. [Equipos](#9-equipos)
10. [Vehículos](#10-vehículos)
11. [Reuniones](#11-reuniones)
12. [Quién es quién: cada persona de la demo y qué hace](#12-quién-es-quién-cada-persona-de-la-demo-y-qué-hace)
13. [Los Excel](#13-los-excel)
14. [Seguridad: qué protege la app y qué no](#14-seguridad-qué-protege-la-app-y-qué-no)
15. [Cosas que faltan o se pueden mejorar](#15-cosas-que-faltan-o-se-pueden-mejorar)
16. [Problemas comunes y qué hacer](#16-problemas-comunes-y-qué-hacer)
17. [Tabla resumen: quién puede qué](#17-tabla-resumen-quién-puede-qué)
18. [Quién hace qué (la matriz de roles)](#18-quién-hace-qué-la-matriz-de-roles)
19. [Datos de ejemplo con historia (versión 27)](#19-datos-de-ejemplo-con-historia-versión-27)
20. [Sedes: quién ve qué](#20-sedes-quién-ve-qué)
21. [Informes para la reunión del miércoles](#21-informes-para-la-reunión-del-miércoles)
22. [Consultar: filtros, fechas y totales](#22-consultar-filtros-fechas-y-totales)
23. [Automatizaciones: correos, recordatorios, resumen semanal y Google Sheets](#23-automatizaciones-correos-recordatorios-resumen-semanal-y-google-sheets)

---

## 1. Qué es la app y de qué partes se compone

**Control** es una app web (se abre en el navegador, también se puede instalar en el celular). Sirve para llevar el control de una empresa en **cuatro módulos**:

| Módulo | Para qué sirve |
|---|---|
| **Equipos** | Computadores y otros equipos: quién los tiene, mantenimiento, backups y las actas de entrega firmadas. |
| **Inventario** | La bodega (artículos y cantidades), los pedidos de material y las **compras** con su autorización. |
| **Vehículos** | Los carros: hoja de vida, documentos (SOAT y técnico-mecánica), novedades y salidas y llegadas con fotos. |
| **Reuniones** | Reuniones con comunidades: llegan por correo, un agente las lee, la Jefe las reparte y cada persona hace su parte. |

Además hay una pestaña **Inicio** con un resumen de lo que le toca a cada persona.

**Cómo está armada por dentro (solo para que sepas):**
- La app se publica en **GitHub Pages**, en la dirección `jrivadeneiramejia1-source.github.io`.
- Los datos y las cuentas viven en **Firebase** (de Google): ahí están Authentication (quién es quién) y Firestore (los datos).
- Las **reglas de Firebase** (`firestore.rules`) son las que de verdad dejan o niegan cada acción. Aunque alguien trucara la pantalla, Firebase le diría que no.
- Los **avisos al teléfono** y el **agente que lee correos** corren en **Cloudflare** (Workers).
- Esta versión es una **demo** con los nombres y cargos del organigrama de la empresa. Los correos (`@example.com`), las cédulas, los teléfonos y todos los casos (compras, reuniones, novedades) son **inventados**.

---

## 2. Palabras que se usan (glosario)

| Palabra | Qué significa |
|---|---|
| **Rol** | El «puesto» de la persona en la app (Jefe, Gerente, Bodega, Compras…). Hay 14 roles. El rol decide casi todo lo que ve y hace. |
| **Nivel** | Lo que la persona puede hacer **en un módulo**. Cada rol trae un nivel por defecto en cada módulo, y la Jefe lo puede subir o bajar para una persona. Ejemplo: en Inventario, «Pide material», «Hace las compras», «Encargada de bodega». |
| **Permiso extra** | Un permiso suelto que se le suma a un rol. Hay tres: «También hace y recibe compras» (Bodega), «También sigue las actas de entrega» (Soporte) y «Encargada de reuniones» (Administrativo). |
| **Plantilla de rol** | Un paquete que crea la Jefe: un rol base, lo que se puede hacer en cada módulo y los permisos extra. Se aplica a varias personas de una vez (copia esos datos al perfil de cada una). |
| **Historial de permisos** | La lista de quién le cambió el rol, los permisos o el acceso a quién, con cómo estaba y cómo quedó. Solo se agrega: nadie la edita ni la borra. |
| **Invitación** | Un papelito digital que dice «este correo puede entrar con este rol». La crea la Jefe (con Excel). Sirve una sola vez. |
| **Código** | Un texto como `LOG-7KQ4-M2XP` que alguien escribe al entrar para quedar con un rol. Hay dos clases: de rol (para roles normales) y de dirección (Gerente y Jefe). |
| **Persona de prueba** | Una persona de la lista de la pantalla de entrada. Se entra tocándola, sin clave. Sirve para presentar la demo. **Su clave es pública**, por eso se apagan cuando se use con datos reales. |
| **Cuenta propia** | La cuenta real de una persona, con su correo y su clave (o con Google). |
| **Correo confirmado** | Cuando una persona crea su cuenta con clave, le llega un correo con un enlace. Hasta que lo toca, no ve nada. Con Google no hace falta (Google ya lo confirmó). |
| **Pausar** | La Jefe le quita el acceso a una persona sin borrarla. Se puede devolver. |
| **Carro asignado** | Cada carro tiene **un conductor asignado** (su nombre y su correo) y cada conductor tiene **un solo carro**. Lo asigna Transporte o la Jefe en la hoja de vida del carro («Cambiar conductor»). El conductor **solo ve lo de su carro**. «Carro» y «placa» son lo mismo. |
| **Disponibilidad** | Por cada artículo de la bodega, solo si **«Hay»** o **«No hay»** (sin cantidad ni precio). Es lo único que ve quien solo pide material. Se actualiza sola cada vez que Bodega cambia el artículo; la Jefe tiene el botón «Recalcular “Hay” y “No hay”». |
| **Función** | Algo suelto que la Jefe le puede dar o quitar a **una persona**, aparte de su rol: «Puede pedir compras», «Ve las cantidades de la bodega» y «Ve todos los carros». Se pone con interruptores «Como su rol · Sí · No» y queda en el historial. |
| **Ayuda** | El botón con el icono de información que hay arriba de cada módulo: explica en 2 o 3 frases qué hace esa sección, quién la ve y por qué (por ejemplo, «Solo ves tu carro porque eres conductor»). |
| **Campana** | El icono arriba donde llegan los avisos de lo que te toca. |
| **Kárdex** | El historial de entradas y salidas de **un** artículo, con lo que quedó después de cada una y **cuánto valía** cada movimiento. |
| **Costo promedio** | Lo que vale cada unidad de un artículo, sacado del promedio de lo que había y de lo que entra en cada compra (ver «Kárdex con plata» en el capítulo 8). |
| **Acta** | La hoja firmada que dice qué equipos se entregaron a una persona (en Equipos), o el registro de lo que pasó en una reunión (en Reuniones). |

---

## 3. Cómo se entra a la app

El botón «Continuar con Google» se prende o apaga con `window.ENTRAR_CON_GOOGLE` en `config.js` (demo: prendido; app real: apagado). Donde esta guía dice «o con Google», solo aplica si está prendido.

Al abrir la app sale la **pantalla de entrada**. Tiene estas partes:

1. **Las personas de prueba** (lista agrupada por unidad, con un buscador). Se toca un nombre y se entra. Sirve para ver cómo se ve cada rol. Si `PERSONAS_PRUEBA` está en `false` en `config.js`, esta lista no aparece.
2. **«Continuar con Google»**: entra con la cuenta de Google de la persona.
3. **Formulario «Entrar con tu cuenta»**: correo y clave.
4. **«Es mi primera vez: crear mi cuenta»**: para quien nunca ha entrado.
5. **«Tengo un código de rol (en vez de invitación)»**: un desplegable para escribir un código.
6. **«Olvidé mi clave»**: manda un correo para poner una clave nueva.

### Las tres formas de tener cuenta

| Forma | Quién la usa | Cómo funciona |
|---|---|---|
| **Persona de prueba** | Para presentar | Tocas el nombre y entras. Solo para demo. |
| **Cuenta con invitación** | La mayoría de la gente real | La Jefe sube un Excel con el correo y el rol. La persona entra con ese correo y queda con ese rol. |
| **Cuenta con código** | Los Gerentes, los Jefes, y quien no esté en el Excel | La persona escribe un código y queda con el rol del código. |

### Qué pasa cuando una persona entra por primera vez

**Con correo y clave:**
1. Toca **«Es mi primera vez: crear mi cuenta»**.
2. Escribe su nombre, su correo y una clave de **10 o más caracteres**.
3. Si tiene invitación, no escribe código. Si no, abre «Tengo un código de rol» y lo escribe.
4. Firebase le manda un **correo de confirmación**. Debe tocar el enlace y volver a la app (si no ve el correo, revisar el spam; hay un botón para reenviarlo).
5. La app busca la invitación de su correo (o usa el código) y le crea el perfil con su rol. Entra.

**Con Google:**
1. Toca **«Continuar con Google»** y escoge su cuenta.
2. Si su correo tiene invitación, entra directo con ese rol.
3. Si no la tiene, la app dice **«Tu correo no está en la lista»** y muestra una casilla **«Código de tu rol»** y otra con su nombre. Escribe su código y entra.

**Reglas importantes de la entrada:**
- Sin correo confirmado, no se ve nada. Esto lo exigen las reglas de Firebase, no solo la pantalla.
- La **invitación sirve una sola vez**: al entrar, se gasta.
- La persona **no escoge su rol**. Lo decide la invitación o el código, y lo revisa Firebase.
- Si el correo **no está en la lista**, la app dice «Tu correo no está en la lista» y no deja ver nada.
- Si la Jefe **pausó** el acceso, la app dice «Tu acceso está pausado».

### Las veces siguientes
Entra con **«Entrar con tu cuenta»** (correo y clave) o con Google. Si olvidó la clave, toca **«Olvidé mi clave»**.

---

## 4. La Jefe: de cero a cien

**Quién es:** Carolina Castillo (Líder de Abastecimiento), según el organigrama. Hoy hay **una sola** Jefe.
**Importante:** tú ya te registraste como Jefe con un código de ejemplo. Ese código **se gastó** y ya no existe.

### 4.1 Crear el código de Jefe (solo si hace falta otro)
Los códigos de **Jefe y Gerente no se crean desde la app**. Se crean **a mano en la consola de Firebase**, y cada uno sirve **una vez y para una persona**.

1. Firebase > **Firestore Database > Datos**.
2. Colección **`codigosDireccion`** (si no existe, **Iniciar colección** con ese nombre).
3. **ID del documento:** el código, en **mayúsculas**, con formato `JEF-XXXX-XXXX` (3 letras, guion, 4, guion, 4). Ejemplo: `JEF-CAR1-A7K2`.
4. Campos:
   - `rol` = `jefe` (texto)
   - `activo` = `true` (booleano)
   - `por` = `consola` (texto)
   - `en` = la fecha de hoy (texto)
5. Guardar.

**¿Por qué no se crean desde la app?** Para que, si alguien le roba la cuenta a la Jefe, no pueda llenar la app de Jefes y Gerentes falsos.

### 4.2 Registrarse como Jefe
1. Abrir la app sin tocar a ninguna persona de prueba.
2. **«Es mi primera vez: crear mi cuenta»**.
3. Escribir nombre, correo y clave (10 o más caracteres), o usar Google.
4. Abrir **«Tengo un código de rol»** y escribir el `JEF-...`.
5. Confirmar el correo si entró con clave.
6. Queda como **Jefe**, y el código desaparece.

### 4.3 Qué ve y qué puede hacer la Jefe
La Jefe es la única que puede **hacer casi todo**. En cada módulo tiene el nivel más alto:

| Módulo | Lo que hace la Jefe |
|---|---|
| **Inventario** | Ve el Panorama. Con cuenta propia autoriza, rechaza y revisa compras hechas sin permiso. Compras cotiza y compra. Bodega recibe. |
| **Equipos** | Todo: entregar, recibir, mantenimiento, revisar actas, programar tareas. |
| **Vehículos** | Todo: ver, asignar, revisar novedades, actualizar documentos. |
| **Reuniones** | Lee los correos con el agente, revisa y reparte las reuniones, autoriza la comida y los carros (y escoge conductor). |
| **Personas y permisos** | Solo ella lo ve (y solo con cuenta propia). Ver 4.4. |

**Lo único que NO puede hacer la Jefe:**
- Decidir sus propias compras. Las decide el Coordinador de compras o, si no lo hay, el Gerente general.
- Tocar a **otra Jefe** o a **un Gerente** (cambiar su rol, pausarlo, cambiarle permisos). Eso solo se hace desde la consola de Firebase.
- Cambiarse permisos a sí misma.
- Crear códigos de Gerente o Jefe (se crean a mano en Firebase).
- Cambiar el «monto del Gerente» (solo lo cambia el Gerente general).
- Reiniciar los datos de prueba (solo la Jefe **de prueba** puede; la real no).

### 4.4 La pantalla «Personas y permisos»
**Dónde está:** toca tu nombre arriba (se abre el menú de persona) > **Personas y permisos**. Solo aparece si entraste con **tu cuenta propia** como Jefe. Si entras como «Carolina Castillo» de prueba, no aparece (a propósito: su clave es pública).

Tiene **cinco partes**, de arriba hacia abajo:

**A) Agregar personas con un Excel**
1. Toca **Descargar plantilla**.
2. La llena: una fila por persona (Nombre, Correo y Rol son obligatorios).
3. Toca **Subir Excel**. La app muestra «Esto entendí del Excel» con cada fila **Lista** o **Con problema**, y explica cada error.
4. Toca **Guardar**: queda una invitación por cada correo.

Lo que se puede escribir en la columna **Rol**: el nombre del rol (Bodega, Compras…) **o el cargo del organigrama** (por ejemplo «Contador», «Recepcionista», «Profesional Licitaciones»). La app lo traduce.
Los Gerentes y Jefes **no pueden ir en el Excel**: la app los rechaza.

**B) Invitaciones esperando que la persona entre**
Lista de invitaciones que nadie ha usado. Cada una tiene el botón **Borrar invitación**.

**B2) Plantillas de rol**
Una plantilla es un paquete: **un rol base, lo que puede hacer la persona en cada módulo y los permisos extra**. La creas una vez y la aplicas a varias personas.
1. Toca **Nueva plantilla**, ponle nombre, escoge el rol base (nunca Gerente ni Jefe), sube o baja el nivel de cada módulo y marca los permisos extra que sirven.
2. En la tarjeta de la plantilla toca **Aplicar a personas**: sale la lista de cuentas que puedes cambiar, con un buscador y casillas. Al aplicarla, a cada persona marcada se le **reemplaza** el rol, los niveles y los extras por los de la plantilla (la app te pide confirmar).
3. **Editar** cambia la plantilla, pero **las personas que ya la usan no cambian solas**: hay que tocar **Aplicar a personas** otra vez (ya vienen marcadas las que la usan).
4. Si después le cambias algo **a mano** a una persona, esa persona deja de contar como «usa la plantilla».
5. **Borrar** quita la plantilla; las personas se quedan con lo que ya tenían.
6. **Ver historial de cambios** muestra los 40 más recientes: quién cambió qué y a quién. Cada cambio de rol, nivel, extra, acceso o plantilla deja su línea.

Las plantillas **no dan más permisos de los que ya existen**: usan los mismos niveles de siempre y las reglas de Firebase los revisan igual. Para ver esto en una presentación hay que entrar con una **cuenta propia de Jefe** (la persona de prueba «Carolina» no tiene este panel).

**C) Personas registradas**
Cada persona que ya entró tiene su tarjeta, con:
- Su nombre, correo, rol y cuándo se registró.
- Una **lista de rol**: la cambias y queda guardado.
- **Pausar acceso / Devolver acceso.**
- **«Qué puede hacer en cada módulo»**: 4 listas (Equipos, Inventario, Vehículos, Reuniones). Opciones: *Como su rol*, *Sin acceso*, *Solo ver*, o un nivel de trabajo.
- **Permisos extra** (cuadros para marcar, solo salen a quien le sirven).

Para los Gerentes y la otra Jefe, la tarjeta dice «Gerente o Jefe: solo se cambia desde la consola de Firebase». Para ti dice «Eres tú».
La persona debe **cerrar y abrir la app** para ver el cambio.

**D) Códigos por rol** (un desplegable)
Un renglón por rol, con **Crear código**, **Copiar** y **Cambiar**.
- El código se ve como `LOG-7KQ4-M2XP`; las 3 letras dicen el rol.
- **Lo pueden usar varias personas** del mismo rol.
- **Cambiar** hace uno nuevo y el viejo **deja de servir**.

**E) Funciones sueltas (dentro de la ficha de cada persona).** Seis interruptores de «Como su rol (sí/no) · Sí · No»: **Da informe en la reunión del miércoles** (disponible para cualquier rol), **Puede pedir compras**, **Ve las cantidades de la bodega**, **Ve todos los carros**, **Registra salidas y llegadas de cualquier carro** y **Puede pedir un carro**. Debajo de cada uno dice en simple qué cambia («Ya no podrá pedir compras (solo material)»). Si le quitas algo que hoy puede hacer, la app avisa antes. Cada cambio deja una línea en el historial y el botón **«Historial de esta persona»** muestra solo los de ella. Las plantillas de rol también llevan funciones. Solo sirven con cuenta propia (las personas de prueba usan siempre lo de su rol, salvo «Da informe en la reunión del miércoles» que viene activado para los coordinadores, TI, Bodega y la Jefe) y Firebase las hace cumplir.

**Al final: «Seguridad».** Un interruptor para **apagar las personas de prueba**. Se usa cuando la app se vaya a usar con datos reales (ver capítulo 14).

### 4.5 Los niveles que se pueden poner por módulo

| Módulo | Opciones |
|---|---|
| **Equipos** | Sin acceso · Solo ver · Encargado (mantenimiento y entregas) · Soporte (recibe y revisa) |
| **Inventario** | Sin acceso · Solo ver · Finanzas (ve todo y también pide) · Pide material · Hace las compras · Encargada de bodega |
| **Vehículos** | Sin acceso · Solo ver · Reporta (novedades y salidas) · Autoriza (revisa novedades y documentos) |
| **Reuniones** | Sin acceso · Solo ver (cada rol hace su tarea ahí, por eso solo se sube o baja a «ver») |

**Ejemplos de uso:**
- A Bodega darle **Vehículos: Transporte (autoriza)**: Bodega ya NO tiene Vehículos de fábrica; con ese nivel la app avisa antes que mezcla aprobar carros con manejar la bodega, y queda en el historial.
- A un Conductor ponerle **Inventario: Encargada de bodega**: ya puede mover la bodega.
- A un Profesional ponerle **Inventario: Solo ver**: ya no puede pedir compras.

### 4.6 Poner la app en marcha de verdad (orden recomendado)
1. Registrar a la **Jefe**.
2. Crear los **3 códigos de Gerente** (uno por persona) y dárselos.
3. Subir el **Excel** con toda la demás gente.
4. Revisar que cada quien tenga el rol correcto y ajustar permisos.
5. Cuando se use con datos de la empresa: **Personas y permisos > Seguridad > Apagar las personas de prueba**, y poner `window.PERSONAS_PRUEBA = false` en `config.js`.

---

## 5. Los Gerentes: cómo entran y qué hacen

### 5.1 Cuántos hay
Hay **3 Gerentes** en la demo: **Oscar Muñoz**, **Santiago Valencia** y **Alejandro Giraldo** (Gerente de Proyectos).

### 5.2 Cómo entra cada uno (¡un código para cada uno!)
**Cada código sirve para una sola persona y una sola vez.** Para tres Gerentes hacen falta **tres códigos distintos**. Si dos usan el mismo, el segundo no entra, porque el código se borró al usarse.

Cómo crearlos, igual que el de Jefe pero con `GER-`:
- Colección `codigosDireccion`, un documento por Gerente.
- ID en mayúsculas, formato `GER-XXXX-XXXX`. Ejemplos: `GER-OSC1-A7K2`, `GER-SAN2-B8M3`, `GER-ALE3-C9P4`.
- Campos: `rol` = `gerente`, `activo` = `true` (booleano), `por` = `consola`, `en` = la fecha.

Cómo entra el Gerente:
1. Toca **«Es mi primera vez: crear mi cuenta»**.
2. Escribe su nombre, correo y clave (o usa Google).
3. Abre **«Tengo un código de rol»** y escribe **su** `GER-...`.
4. Confirma el correo (si entró con clave).
5. Entra como Gerente; el código se borra solo.

### 5.3 Qué puede hacer el Gerente (y el Gerente general)
| Módulo | Qué hace |
|---|---|
| **Inventario** | Ve el **resumen a detalle** y **todas las compras** (qué, cuánto vale cada cosa, a quién, para qué, cotizaciones). **Autoriza compras solo si es el Gerente general** (ver abajo). Puede **pedir** compras. Las compras del Gerente general nacen autorizadas cuando el destino no tiene coordinador de proyecto. Solo el Gerente general puede cambiar el monto de segunda autorización. En **Proyectos** puede revisar las salidas de bodega de cada proyecto. |
| **Equipos** | Solo ver (Resumen, Equipos, Actas, Personas). |
| **Vehículos** | Solo ver (Resumen, Reportes, Carros, Novedades). |
| **Reuniones** | Solo ver (Resumen, Próximas, Realizadas y canceladas). |

**Quién autoriza las compras ahora:**
1. La **Jefe con cuenta propia** o el **Coordinador de compras** pueden autorizar hasta **$5.000.000 inclusive** con el monto inicial. También revisan compras hechas sin autorización. En la demo, la Jefe de prueba conserva la vista de consulta.
2. Por encima del monto, la Jefe o el Coordinador pasan la compra a **todos los Gerentes generales**. Basta una decisión. Los demás reciben por correo quién decidió, si autorizó o rechazó y la fecha y hora de Colombia.
3. Lo que **pide la Coordinadora** lo autoriza el Gerente general. Cuando hay un Coordinador de proyecto asignado, primero se confirma la cotización. Lo que pide el Gerente general nace autorizado (en un proyecto con coordinador, cuando este confirma). Consulta la sección 8.2.
4. El Gerente general también puede decidir **cualquier pedido** sin esperar a la Coordinadora (acceso total). Los demás Gerentes (Santiago Valencia, Alejandro Giraldo) solo ven los resúmenes y el detalle de cada cosa.
5. El permiso «Gerente general» **no lo marca la Jefe**: se pone a mano en la consola de Firebase (en `usuarios/<uid>`, el campo `extras` con `["general"]`). Ya no existe el «respaldo de 2 días».

**El monto del Gerente (5.000.000 por defecto, «más de»):** solo el Gerente general (con cuenta propia) lo cambia, con el botón **«Cambiar el monto»** que sale en su **Resumen** de Inventario (tarjeta «Compras que decides tú»). La persona de prueba no puede. Así la Jefe no puede subirlo para saltárselo.

**Lo que NO puede hacer el Gerente:**
- Ver «Personas y permisos» (ni manejar códigos ni personas).
- Autorizar una compra que **él mismo** pidió.
- Comprar ni recibir.
- Cambiar nada en Equipos, Vehículos o Reuniones.

---

## 6. Cómo entra la gente normal (invitación y códigos)

### Camino 1: invitación (el normal)
**Lo hace la Jefe:**
1. Personas y permisos > **Descargar plantilla**.
2. Llena una fila por persona.
3. **Subir Excel** > revisar > **Guardar**.

**Lo hace cada persona:**
1. **«Es mi primera vez: crear mi cuenta»**.
2. Con su correo y una clave (o con Google).
3. Confirma el correo.
4. La app busca su invitación y le pone el rol.

**Detalles:**
- El correo debe ser **el mismo** del Excel.
- La invitación se gasta al entrar.
- Si el correo no está: «Tu correo no está en la lista».

### Camino 2: código por rol
**Lo hace la Jefe:** Personas y permisos > **Códigos por rol** > **Crear código** > **Copiar** > se lo pasa a la persona.
**Lo hace la persona:** «Es mi primera vez» > abre **«Tengo un código de rol»** > escribe su nombre y el código, y crea su cuenta.
- La app **primero pide confirmar el correo** (el enlace que llega) y solo después aplica el código: Firebase no deja crear el perfil con el correo sin confirmar. La persona toca **«Ya toqué el enlace»** y entra sola, sin volver a escribir el código. (El nombre y el código se guardan solo en la pantalla mientras tanto: si cierra la página antes de confirmar, al volver le sale el cuadro para escribirlos otra vez.)
- Lo pueden usar varias personas del mismo rol.
- Si se filtra, la Jefe toca **Cambiar** y el viejo muere.

### Qué pasa después de entrar
La persona ve **solo las pestañas de su rol**. La Jefe puede, después, cambiarle el rol, pausarla o ajustarle permisos.

---

## 7. Las pantallas de la app (lo que se ve)

### 7.1 La barra de arriba
- El **logo** y el nombre «Control».
- La **campana** (avisos). Muestra un número cuando hay avisos nuevos.
- Tu **nombre y rol** (un botón). Al tocarlo se abre el menú de persona.
- El botón de **tema claro/oscuro**.

### 7.2 El menú «Cambiar de persona» (tocando tu nombre)
Es una hoja que sube desde abajo, con estas partes de arriba hacia abajo:
- **Tu cuenta:** tu nombre, correo y rol (solo si entraste con cuenta propia).
- **Personas y permisos:** solo la Jefe con cuenta propia. Abre el panel del capítulo 4.4.
- **La lista de personas de prueba** (agrupada por unidad, con buscador): tocas una y ves la app como la ve ella. Sirve para mostrar los permisos en vivo. Solo mientras las personas de prueba estén encendidas. Si tocas una, sales de tu cuenta propia.
- **Permisos de [la persona]:** una tabla que dice qué puede hacer la persona actual en cada módulo.
- **Avisos en este teléfono:** «Activar avisos», «Mandarme uno de prueba» y «Apagar».
- **Datos de prueba — Reiniciar los datos de prueba:** borra lo que se haya cambiado y vuelve a poner los datos de ejemplo con las fechas de hoy. Solo la Jefe **de prueba** lo ve. Úsalo antes de presentar.
- **Salir** y **Cerrar**.

### 7.3 Las pestañas de abajo
**Inicio · Equipos · Inventario · Vehículos · Reuniones.** Cada persona ve **solo las que su rol permite** (por ejemplo, un Colaborador no ve Equipos ni Vehículos).

### 7.4 Inicio
**Solo salen los módulos que la persona puede usar** (no hay tarjetas con candado ni avisos de «sin permiso»: lo que no puede usar no se muestra). Un resumen de lo que le toca en cada módulo que puede ver: números de lo pendiente (compras por autorizar, pedidos por entregar, reuniones próximas, actas por registrar, etc.). Tocar un número lleva a esa lista.

### 7.5 La campana y los avisos
- **Campana (dentro de la app):** a cada rol le llegan los avisos de lo que le toca. Ejemplos: «Compra por autorizar», «Te autorizaron la compra», «Tienes un viaje», «Reunión nueva: ¿vas?».
- **Avisos al teléfono (opcional y gratis):** con «Activar avisos», el teléfono recibe una notificación. En iPhone primero hay que instalar la app (Compartir > Agregar a inicio).
- Los avisos por rol llegan a quienes cumplen esa función. Los avisos personales se envían al correo de destino y a los teléfonos vinculados a esa cuenta. El Coordinador de proyecto recibe los personales de su proyecto cuando hay una cotización por confirmar, cuando Bodega entrega o cierra un pedido y cuando Compras registra una compra (incluidas las que quedaron sin autorizar) o Bodega la recibe.

### 7.6 «¿Salir sin guardar?»
En Equipos, Vehículos e Inventario, si escribiste algo (o tomaste una foto o dibujaste una firma) y tocas **Cancelar**, la tecla Escape o fuera de la hoja, la app pregunta «¿Salir sin guardar?». **Cancelar** (te quedas y no pierdes nada) o **Salir sin guardar** (Leave without saving: se pierde lo escrito). Al guardar no pregunta, y en las hojas donde solo se mira (hoja de vida, detalle) tampoco.

---

## 8. Inventario a fondo (compras, bodega, pedidos)

### 8.1 Las secciones de Inventario según el nivel de cada persona

| Nivel | Quién lo tiene por defecto | Secciones que ve |
|---|---|---|
| **Jefe** | La Jefe | Panorama, Qué hay que hacer, Existencias, Movimientos, Pedidos de material, Compras, Proveedores, Conteo, Resumen |
| **Bodega** | Bodega (Andrés Beltrán) | Qué hay que hacer, Existencias, Movimientos, Pedidos de material, Compras, Proveedores (solo ver, salvo con el extra «compra»), Conteo, Resumen |
| **Compra** | Compras | Qué hay que hacer, Existencias, Compras, Proveedores, Pedidos de material, Movimientos, Resumen |
| **Coordina** | Coordinador de compras (Mauricio Giraldo) | Qué hay que hacer, Compras, Proveedores (solo ver), Existencias, Pedidos de material, Movimientos, Resumen |
| **Proyecto** | Coordinador de proyecto | Lo que me toca, Existencias (cantidades), Pedidos de material, Compras, Movimientos y Proyectos. Ve los registros de los proyectos a su cargo y sus propios pedidos. |
| **Gerente** | Los Gerentes | Resumen, Proyectos y «Lo mío» si ya pidieron algo |
| **Finanzas** | Financieros (3 personas) | Existencias, Movimientos, Pedidos, Compras, Proveedores (solo ver), Resumen |
| **Ver** | Consulta | Existencias, Movimientos, Pedidos, Compras, Resumen (solo mirar) |
| **Pide** | Casi todos los demás | **Lo mío**, Existencias (solo «Hay» o «No hay») y Pedidos de material. **«Compras» solo sale** si puede pedir compras o tiene compras suyas de antes (y entonces solo las lee). Las cifras de arriba son «Lo que no hay» y «Tus pedidos en espera» |

**Proyectos** también aparece en el menú de Inventario para todos los niveles de la tabla excepto «Pide». El Administrador puede ver y gestionar proyectos. Consulta la sección 8.8.

**Qué significa «Pide»:** la persona pide **material** a la bodega, pero **no ve los movimientos**, **no ve cantidades ni precios** (de cada artículo solo ve **«Hay»** o **«No hay»**, la «disponibilidad»), **no pide compras** y, con cuenta propia, **solo ve sus propios pedidos y compras**. Sin tabla de existencias, sin clase ABC y sin «bajo del mínimo».

**El Gerente también pide material**. Quien registra la compra no puede recibirla. La Jefe con cuenta propia comparte la autorización con quien tenga el nivel «Coordina las compras». Compras cotiza y compra. Bodega recibe.

**Quién pide compras por defecto:** Gerentes, Bodega, Compras, Coordinador de compras y Coordinador de proyecto. En **Existencias**, el Coordinador de proyecto ve cantidades por bodega en una copia sin precios. Su ficha de proyecto muestra los gastos de ese proyecto. A una persona con nivel «Pide», la Jefe le puede dar las funciones «Puede pedir compras» o «Ve las cantidades de la bodega».

### 8.2 El camino de una compra (de principio a fin)

```
Con coordinador asignado al proyecto
Pedido → Compras cotiza → El proyecto confirma → Se autoriza → Compras registra → Bodega recibe

Sin proyecto o sin coordinador asignado
Pedido → Se autoriza → Compras registra → Bodega recibe
```

**Estados que se ven:** Pedido · Por confirmar del proyecto · Por autorizar · Falta el Gerente · Falta comprar · Rechazada · Comprado · Recibido · Sin autorizar.

**Paso 1. Pedir.**
- Quién: las personas que tienen activa la función **«Puede pedir compras»** (ver 8.1).
- Cómo: botón **«Pedir una compra»**.
- Escribe qué necesitas, la cantidad, la unidad, la categoría, el valor y para qué lo necesitas. Puedes sugerir un proveedor.
- En **Proyecto**, busca por código o nombre y escoge el destino. Como Coordinador de proyecto, escoge obligatoriamente uno de tus proyectos abiertos. Si la compra viene de un pedido de material, revisa el proyecto propuesto. Para un gasto general puedes elegir **Oficina / sin proyecto** si tu nivel lo permite. Para cargar un gasto al proyecto Oficina, escoge **OFI-00 · Oficina**.
- Una compra admite **hasta 100 artículos** y **hasta 3 fotos de cotización** para toda la compra. Puedes pegar una lista, cambiar cantidades con − y +, y continuar un borrador guardado en este teléfono.
- **«¿Va a la bodega?»** se contesta en dos pasos. Con **«No va a la bodega»** no sale ninguna lista: la compra se entrega a quien la pidió. Con **«Sí, va a la bodega»** aparece **«¿Cuál artículo de la bodega?»**: al escoger uno se llena solo el nombre, unidad, categoría y valor, y al recibir la compra la cantidad se suma a ese artículo.
- Si el artículo **todavía no existe**, se escoge la primera opción, **«Artículo nuevo (todavía no está en la bodega)»**, y la app pregunta **«¿En qué bodega va?»**. El artículo se **crea al recibir la compra**, con su primera entrada en el kárdex (mínimo 1 y máximo igual a lo comprado; se pueden cambiar después con «Editar artículo»). Si ya existe uno igual en esa bodega, la app lo avisa y se escoge de la lista; si alguien lo crea mientras tanto, lo que llega se suma a ese.
- La app no deja pedir un artículo que ya tiene una compra en curso.

**Paso 2. Cotizar y confirmar el proyecto.** Si hay un coordinador asignado al proyecto, Compras abre **Cotizar** y guarda proveedor, valores por artículo y hasta tres fotos. En **Lo que me toca**, el coordinador ve el total recalculado, cuánto ha gastado el proyecto y cuánto quedaría del presupuesto con esa compra. Puede **Confirmar**, incluso si pidió la compra, o **Devolver** con un motivo para que Compras cotice de nuevo. Quedan guardados el correo, la fecha y el total confirmado. Al cambiar un artículo o subir el total más del **10 %** frente a lo confirmado, Compras debe enviarla otra vez a confirmar.

**Paso 3. Autorizar.** Para los proyectos con coordinador, la autorización empieza después de que este confirma.

| Quién pidió | Quién autoriza |
|---|---|
| Otra persona, incluido el Coordinador de proyecto | **Jefe con cuenta propia o Coordinador de compras**. Hasta el monto inclusive basta una firma. Por encima del monto, pasa a Gerencia general. |
| **La Jefe** | Coordinador de compras o, si no lo hay, Gerente general. |
| **El Coordinador de compras** | **Gerente general**, después de la confirmación del proyecto cuando aplica. |
| **El Gerente general** | Lo que él pide **nace autorizado**. En un proyecto con coordinador, Compras la cotiza y **queda autorizada en cuanto el coordinador confirma** (a nombre del Gerente general). |

El **Gerente general puede decidir cualquier pedido ajeno** después de la confirmación del proyecto cuando corresponda, aunque exista Coordinador de compras y el valor sea inferior al monto.

Quien autoriza ve cada artículo con su precio, el **total declarado** y la **suma de las líneas**, además del proveedor, el motivo, las cotizaciones, las existencias y el último precio pagado. Si las cifras difieren, aparece en rojo «El total no coincide con la suma de las líneas» y el botón **Autorizar** se desactiva. En compras de más de cinco líneas, **Cuadre** también marca la diferencia y permite abrir la compra.
Puede **autorizar** o **rechazar** (con un motivo que ve quien pidió).
**Nadie autoriza ni rechaza su propio pedido.** La confirmación del coordinador valida la cotización antes de autorizar.
Quien decide deja su **correo** en la compra (para que nadie se haga pasar por otro).

**Paso 4. Comprar.**
- Compras o Bodega con el permiso extra de compras.
- Cómo: sobre la compra autorizada, **«Registrar compra»**: proveedor, **valor pagado** y **foto de la factura** (con la cámara de la app, o «Escoger de la galería», que queda marcada «No se tomó en la app»).
- Si la factura supera el valor autorizado, aparece «El pago pasa de lo autorizado. Vuelve a pedir autorización». Revisa el valor por artículo y toca **Volver a pedir autorización**. La app guarda el nuevo precio y solicita una nueva firma. El pago queda pendiente.
- Si el precio sube más del **10 %** sobre lo confirmado, primero debe confirmar el proyecto. También se pide confirmación al cambiar la referencia o modificar precios en listas de más de cinco líneas. Una baja o un precio igual no exige nueva autorización por sí solo.

**Compra sin autorización:** si Compras compró algo sin pedir permiso, se registra como «**Sin autorizar**» y la Jefe con cuenta propia, la Coordinadora o el Gerente general la **marcan como revisada** (con una nota).

**Paso 5. Recibir.**
- Quién: **Bodega** (y la Jefe).
- Cómo: «**Recibir en bodega de Guamal**» (si es un artículo de bodega, se suma solo a las existencias; el botón dice la bodega a la que va) o «**Recibir la compra**» (si trae varios artículos, se dice cuánto llegó de cada uno).
- Si llegó **menos** de lo comprado, avisa a la Jefe.
- **Recibir en otra bodega.** Cada artículo trae **«Llegó a la bodega»** (por defecto la pedida). Si de verdad llegó a otra, se escoge esa y se escribe **«¿Por qué llegó a otra bodega?»** (mínimo 5 letras; lo ve quien pidió). Entra al mismo artículo de esa bodega (mismo nombre y unidad) o se crea allí, el movimiento queda en la bodega donde llegó, el historial de la compra lo dice y el cuadro «Recibido» escribe «llegó a Bogotá». Si dos líneas de la compra serían el mismo artículo en esa bodega, la app dice **«Recíbelos de a uno»**.
- **La bodega de cada línea.** Cada línea de una compra guarda su bodega (`bodega`; vacía si no va a bodega) y la compra puede guardar el pedido del que nació (`solicitudId`). En la lista de compras hay un filtro desplegable de bodega (**«Todas las bodegas»**, Riohacha, Guamal, Bogotá —toca la lista; también puedes escribir para buscar—), y cada tarjeta dice «va a Guamal».

**Cada paso queda en el historial de la compra**, y el historial **solo crece**: no se puede borrar ni cambiar lo que ya está.

**El cuadro «Autorizado · Pagado · Recibido».** En **Ver detalle** de una compra ya pagada o recibida, cada artículo trae lo que se autorizó, lo que se pagó y lo que llegó, lado a lado. Lo que se pagó **más del 10 %** de lo autorizado, o lo que **llegó menos**, sale en rojo con un ícono de aviso (por ejemplo «+25 %» o «faltan 2»), y la fila de abajo suma el total. El pago se anota por toda la compra; en las de varios artículos, la app lo reparte entre ellos según lo que valía cada uno al pedirlo. Lo recibido sale de los movimientos de bodega, así que quien no ve movimientos ve «—».

**Orden de compra para el proveedor.** En **Ver detalle** de una compra **autorizada o ya comprada** hay un botón **«Orden de compra (imprimir o PDF)»**. Arma un papel con el logo, el número **OC-** (el código corto de la compra, por ejemplo OC-006), la fecha, el proveedor, para qué es, **«ENTREGAR EN:»** (la bodega, o «No va a bodega»; si hay varias bodegas, cada artículo lleva la suya entre paréntesis), cada artículo con su cantidad y valor, el total, quién pidió y quién autorizó, y la nota «Documento de prueba». En el computador se imprime; en el celular, la opción **«Guardar como PDF»** (Save as PDF) lo deja listo para mandarlo por WhatsApp o correo. No lleva número seguido (OC-0001, OC-0002…): eso necesitaría un cambio en las reglas de Firebase, como las actas de Equipos.

**Pedir compra de todo lo bajo.** En **Qué hay que hacer**, cuando hay **dos o más** artículos agotados o bajos del mínimo sin compra en curso, sale el botón **«Pedir compra de todo lo bajo (N)»**: abre **una sola compra** con esos artículos ya puestos (el agotado primero, con la cantidad que falta para llegar al máximo y su valor). Una compra lleva hasta 100 artículos. Si hay más de 100, empieza por los más urgentes y luego pide los demás. Se revisa y se envía como cualquier compra.

- Una compra de más de cinco líneas vuelve al proyecto si se recotiza con cambios en los artículos o sus valores. Una compra de 2 o más artículos solo pasa a **Recibido** cuando trae una anotación de recepción por línea. Las cantidades que no sean enteros de 1 a 99.999 se ignoran al calcular totales y **Cuadre** las marca («Pedido con cantidad inválida»).

### 8.3 Pedidos de material (cosas de la bodega)

1. Toca **Pedir material**, escoge el proyecto y la bodega y escribe para qué necesitas los artículos. Puedes pedir hasta **100 líneas**. Cada buscador muestra primero los artículos de la bodega elegida. Usa − y + o escribe la cantidad. Enter pasa a la siguiente cantidad. Arriba ves el número de artículos y los totales por unidad.
2. Con **Pegar una lista**, pega dos columnas de Excel en cualquier orden o líneas de un correo, por ejemplo «5 camisas talla M» o «Libretas (3)». Toca **Revisar lista** para usar el lector normal dentro de la app (no envía el texto a internet). En la **demo** también aparece **Leer con IA (prueba)** (`IA_PEDIDOS = true` en `config.js`): envía el texto y el catálogo de esa bodega al Worker `agente-demo` (`POST /pedido`, con Gemini gratis) para emparejar líneas escritas en texto libre, muestra «Leyendo con Gemini…» y luego la misma tabla de revisión marcando en ámbar las de **baja confianza** para que las revises antes de agregarlas. Si Gemini falla o no tiene clave, avisa «No se pudo leer con IA. Usé el lector normal.» y usa el lector sin IA. En la app real `IA_PEDIDOS` va en `false` (el botón queda oculto porque el plan gratis de Gemini puede usar los datos enviados). Corrige las coincidencias dudosas, escoge el artículo si falta en el catálogo de esa bodega y agrega las líneas marcadas. En una compra también puedes comprar por nombre si el artículo aún no está en el catálogo.
3. El **borrador** queda en este teléfono por persona, proyecto y tipo de trámite. Al volver, escoge **Seguir con el borrador** o **Empezar de cero**. Si el envío sale bien, la app retira su borrador.
4. Bodega abre **Entregar material** y revisa cada cantidad propuesta. Puedes escoger otra bodega por línea y escribir el motivo. Si no hay lo que falta, marca **No hay lo que falta** y explica por qué.
5. La app registra una salida en el kárdex por línea entregada. En los pedidos nuevos, los artículos y cantidades pedidas (`lineas`) quedan fijos y las entregas se guardan aparte (`entregas`), para que las reglas de Firebase impidan cambiar lo que pidió la persona; los pedidos viejos sin `entregas` siguen funcionando igual. Si se corta el guardado, vuelve a abrir el pedido y revisa lo que quedó pendiente. Puedes retomar en **Pedidos de material → Entregados en parte**. **Ver detalle** muestra lo pedido, lo entregado, los motivos y las compras vinculadas. Las cantidades inválidas (fuera de 1 a 99.999) se muestran como 0 en faltantes y salen avisadas en el **Cuadre**.
6. Con **Pedir compra de lo que falta** abres una sola compra con las líneas faltantes, el proyecto y el vínculo al pedido. Revisa los valores y envíala para que siga el flujo de cotización, confirmación y autorización.

#### Kits

En **Inventario → Kits**, la Jefe, el Administrador y Bodega pueden crear, editar o desactivar un kit. Cada línea lleva la cantidad **por persona**. En un pedido abre **Usar un kit**, escoge el kit y escribe cuántas personas van. La app multiplica las cantidades y suma las que ya estén en el pedido. La demo trae **Kit de campo por persona** y **Kit de papelería de reunión**.

### 8.4 La bodega (Existencias y Movimientos)
- **Existencias:** cada artículo con su cantidad, mínimo, máximo, ubicación y estado (**Bien · Bajo del mínimo · Agotado**). Arriba de la lista está **«Escanear código»** y, en pantallas anchas, el botón **Tarjetas · Tabla** (ver más abajo).
- **Código del artículo (opcional).** Al **agregar o editar** un artículo se puede escribir su **código de barras o el que cada quien use**: **de 3 a 30 letras o números, sin espacios ni guiones** (la app lo pasa a mayúsculas). El campo trae un botón para **escanearlo con la cámara**. En una bodega no puede haber dos artículos con el mismo código (la app dice cuál lo tiene). Con el código, el artículo sale en el buscador y en **«Escanear código»**: abre su hoja; si el mismo código está en dos bodegas, deja las dos en el buscador para escoger. Al trasladar un artículo a una bodega donde no existía, el código viaja con él si allá nadie lo usa. **El código todavía no va en el Excel de base de datos** (la columna «ID» del Excel es otra cosa: es el número interno del artículo y no se cambia).
- **Tabla de existencias (también en el teléfono, donde se mueve de lado con el dedo).** El botón **Tarjetas · Tabla** cambia cómo se ven los artículos; la elección **se recuerda en ese navegador**.
- **Clase ABC.** Dice qué artículos mueven más plata. Se calcula con **lo que salió de la bodega en los últimos 90 días** (entregas y daños; los traslados no cuentan), **valorizado** (cantidad × costo). **A** = los que suman el **80 %** de ese valor, **B** = el **15 %** siguiente y **C** = el resto (también lo que no salió nada). Si no hay ninguna salida en 90 días, no hay clase. Se ve en la tabla, en la hoja del artículo y en «Te toca contar hoy».
- **Movimientos:** cada entrada, salida y ajuste (del más nuevo al más viejo), **cada uno con la etiqueta gris de su bodega** (`bodega`). Filtros desplegables de tipo y de bodega (**«Todas las bodegas»**, Riohacha, Guamal, Bogotá, con número; toca la lista y también puedes escribir para buscar): **empieza en «Todas las bodegas»** aunque en Bodega esté escogida otra. Un traslado se lee «Traslado de Riohacha a Guamal» en las dos bodegas; la salida de Bogotá que atendió un pedido para Riohacha sale en «Bogotá» y no en «Riohacha». Los movimientos viejos sin bodega toman la de su artículo (o salen sin bodega, solo en «Todas»). Quien solo pide **no los ve**.
- **Registrar entrada o salida:** primero se escoge la **Bodega** y luego el artículo de esa bodega.
- **Historial completo del artículo:** en la hoja de cada artículo, de 30 en 30, con el porqué de cada movimiento, orden en lista desplegable («Lo más nuevo primero» / «Desde el comienzo»), la fila **«En otras bodegas»** y el interruptor **«Ver también las otras bodegas»**. Se arma en pantalla; no escribe nada nuevo. Si el artículo está agotado o bajo y en otra bodega sobra, trae **«Traer de Bogotá»** (abre el traslado ya llenado).
- **Quién mueve la bodega:** Bodega y la Jefe.
- Bodega puede: registrar **entradas** (al tocar «Registrar entrada» la app pregunta qué entra: una **devolución**, donde se escribe quién la devolvió, o **«Llegó una compra»**, que lista las compras por recibir y abre su formulario de «Recibir») y **salidas** (entrega, daño o pérdida), **crear y editar artículos** y hacer el **conteo**. Cada movimiento queda con su motivo: *Cantidad inicial, Compra recibida, Entrega, Devolución, Ajuste por conteo* o *Daño o pérdida*.
- **Conteo físico** (en tres pasos, siempre de **una bodega**):
  1. Se escoge la **bodega** (Riohacha, Guamal o Bogotá) y, si se quiere, una **categoría**. Ahí mismo dice cuándo fue el último ajuste por conteo de cada bodega.
  2. Se cuenta. **La app no dice cuánto cree que hay** (así nadie copia el número): cada artículo trae su estante para encontrarlo, y se deja en blanco lo que no se contó. **Lo que se escribe se guarda en el teléfono**: si se cierra a medias, al volver dice «Tienes un conteo sin terminar de Guamal» y se sigue donde se iba (o se empieza de cero).
  3. **Revisar:** recién ahora aparece, por cada artículo, lo contado, lo que decía la app y la diferencia (las que no cuadran van primero y en rojo). Si hay diferencias se escribe el **motivo** y se guarda; la app ajusta y deja un movimiento por cada una. Si mientras se revisaba alguien movió la cantidad de un artículo, la app avisa y muestra la revisión otra vez sin guardar.
  - Un conteo que cuadra del todo no deja ajustes, así que no aparece en «último ajuste por conteo». Pero **cada artículo contado, cuadre o no, queda con la fecha de hoy como su «último conteo»** (se ve en su hoja).
- **«Te toca contar hoy»** (tarjeta arriba en Conteo, para Bodega y la Jefe). Es el conteo por clases: lo de **clase A se cuenta cada 30 días, lo B cada 90 y lo C cada 180**. La tarjeta lista, de a **10**, lo que ya toca (lo que **nunca se contó** o pasó su plazo; primero la clase A y, dentro de cada clase, lo más viejo), con su estante y cuándo se contó por última vez. Trae un botón por bodega, **«Contar en Riohacha (5)»**, que abre el conteo con **solo esos artículos**. Lo escrito se suma al borrador de la bodega sin borrar lo que ya había de otros artículos. Los datos viejos, sin fecha de conteo, usan la fecha de su último ajuste por conteo.
- **Kárdex:** el historial de **un** artículo con lo que quedó después de cada movimiento (y su Excel, con columna «Bodega»; el título dice «Kárdex: X (Bodega Y)»).
- **Kárdex con plata (costo promedio ponderado):** cada movimiento guarda a cuánto entró o salió cada unidad (**costo unitario**), cuánto vale el movimiento (**valor**) y cuánto vale lo que quedó (**valor que quedó**). El Excel del kárdex trae esas tres columnas y el título dice cuánto vale hoy lo que hay.
  - Cuando se **recibe una compra**, cada unidad entra a lo que se pagó por ella (total pagado ÷ cantidad comprada; en las compras de varios artículos, lo pagado se reparte según lo que valía cada línea al pedirla) y el **costo del artículo se recalcula con el promedio** de lo que había y lo que entra. Ejemplo: había 10 a $1.000 y llegan 5 a $1.300 → el costo pasa a **$1.100** (hay 15, valen $16.500). Si después salen 3, el movimiento vale **$3.300** y lo que queda (12) vale **$13.200**.
  - Las **salidas, las entregas, los daños, los conteos y los traslados** usan el costo promedio de ese momento. Un traslado lleva el mismo costo a la otra bodega (si allá ya había, se promedia).
  - «Salió de bodega este mes» en el Resumen suma lo que valía cada salida **cuando salió** (no al precio de hoy).
  - Los movimientos de **antes** de este cambio no traen valores: el kárdex dice «sin dato» en vez de inventarlos.
  - El «Precio aprox.» del artículo es este mismo costo promedio; si alguien lo cambia a mano (o por Excel), el nuevo valor manda desde ese momento.
- **Regla de oro:** **cada cambio de cantidad deja su movimiento en la misma escritura**. No se puede cambiar el stock sin dejar rastro. La cantidad **nunca queda negativa**.
- Si un artículo se **daña o se pierde**, se avisa a la Jefe.

### 8.4.1 Proveedores
La parte **Proveedores** es la lista de a quién se le compra. Cada tarjeta dice el nombre, el **NIT** (si lo tiene), cuántas compras se le han hecho, cuánto se le ha pagado **este año** y la última compra. Arriba está el buscador (nombre, NIT o contacto); salen primero los que más se compraron este año.
- **Ficha:** al tocar un proveedor se ve su contacto, sus compras hechas y **«Último precio por artículo»**: lo que se pagó la última vez por cada cosa, comparado con la compra anterior (*Subió 11 %*, *Bajó 5 %* o *Una sola compra*). En una compra con varios artículos lo pagado se reparte según lo que valía cada uno al pedirlo, igual que en el cuadro de la compra.
- **Quién ve:** Compras, la Coordinadora, Bodega, Financiero, Gerente y la Jefe. Quien no tiene Inventario con esos niveles (por ejemplo, quien solo pide material) no ve esta parte.
- **Quién agrega y cambia:** quien hace las compras (Compras, la Jefe y Bodega con el extra «compra»). Con **Agregar proveedor** basta el nombre; lo demás (NIT, contacto, teléfono, correo, nota) es opcional.
- **NIT:** se escribe con su dígito, sin puntos y con un guion: `900000001-2`. La app calcula el dígito de verificación (el de la DIAN) y, si no cuadra, dice cuál debería ser. No acepta dos proveedores con el mismo NIT ni con el mismo nombre (da igual una mayúscula o una tilde).
- **Al registrar una compra** («Registrar compra» o «Registrar compra hecha sin autorización») el campo **Proveedor** es una lista con los que ya hay: se escoge uno o se escribe uno nuevo, y el nuevo **se agrega solo** a Proveedores (sin NIT; se completa después en su ficha). La compra guarda a qué proveedor pertenece; las compras de antes, que solo traían el nombre, se reconocen por el nombre.
- **Borrar:** solo la Jefe, y solo un proveedor que **no tiene compras** (así no se pierde de dónde salió lo que se compró). Si se equivocaron en un nombre, se edita.
- El Excel del Resumen trae una hoja **Proveedores** (NIT, contacto, compras hechas, pagado este año y última compra).

### 8.5 El Panorama (solo la Jefe)
Lo urgente en un solo lugar: artículos agotados, compras que esperan la primera autorización o la de Gerencia general, compras hechas sin autorización, compras pagadas con más de lo autorizado, pedidos de material que llevan más de 2 días esperando, artículos bajos del mínimo, compras por comprar y por recibir. Debajo trae exactamente las mismas secciones detalladas del **Resumen** (ver 8.6), con selector de período, filtro por bodega y tarjetas y barras tocables para ver y descargar el detalle.

### 8.6 El Resumen
Para quien lo ve (Gerente, Jefe, Bodega, Compras, Coordinador de compras, Finanzas y Consulta):
- **Selector de período arriba:** lista desplegable con **Este mes** (por defecto), **Mes anterior**, **Semana de la reunión** (miércoles a martes), **Últimos 3 meses**, **Un día** y **Escoger fechas** (desde/hasta) —toca la lista; también puedes escribir para buscar—. Junto al selector está el botón **«Filtrar»**, que abre la pestaña **Consultar** con el mismo período y bodega.
- **Todo se puede tocar para ver el detalle y descargarlo:** al tocar cualquier **tarjeta de cifra**, etapa de compra o **barra de gráfica** se abre una hoja compacta con el resumen arriba («N registros · Total …»), cada registro en 2 líneas, el total abajo, el botón **«Ver en Consultar»** (para seguir filtrando ese grupo) y **«Descargar este detalle»** (Excel). Desde ahí puedes tocar cualquier compra, artículo, movimiento o pedido para abrir su vista.
- **Pestaña «Consultar»** (después de Resumen): filtros por fechas, tipo (Entradas, Salidas, Traslados, Compras), bodega, proyecto, categoría, persona, proveedor y artículo, con totales calculados y la historia (kárdex) de un artículo. Ver capítulo 22.
- **Tarjetas tocables:** Valor en bodega (hoy), Comprado/Gastado en el período (y lo sin autorizar), Entró a bodega en el período (sin traslados), Salió de bodega en el período (sin traslados) y Pedidos de material pendientes (hoy), además de las etapas de compras y **«Cómo está cada bodega»**.
- **Tres gráficas con listas desplegables para cambiar lo que se ve** (toca la lista; también puedes escribir para buscar; muestran las 5 primeras barras y **«Ver todos (n)» / «Ver menos»**, más una línea corta de lectura debajo):
  - **Movimiento de bodega:** tipo **Salidas · Entradas · Traslados** y «Ver por» (Salidas: Bodega, Proyecto, Categoría, Persona que recibió, Artículo en unidades; Entradas: Bodega, Categoría, Proveedor; Traslados: Ruta origen → destino, Artículo).
  - **Compras:** Ver por **Persona que pidió · Categoría · Proveedor · Estado**.
  - **Pedidos de material:** Ver por **Estado · Persona**.
- Con la lista de **Bodega** (**«Todas las bodegas»**, Riohacha, Guamal, Bogotá) cambian todas las cifras, barras y detalles (en una compra de varias líneas solo cuentan las de esa bodega). Trae también botón de **descargar Excel** e **Informe**.

### 8.7 Lo que nadie puede hacer en Inventario
- Borrar compras ni movimientos (son el rastro de lo gastado).
- Editar una compra ya autorizada.
- Borrar un proveedor que ya tiene compras (solo la Jefe borra uno sin compras).
- Autorizar lo suyo.
- Crear un pedido o un movimiento sin bodega, o cambiar la bodega de un pedido (las reglas de Firebase lo niegan).
- Entregar un pedido desde otra bodega, o recibir una compra en otra bodega, sin escribir por qué.
- Ver lo de otros, si solo tiene nivel «Pide».

### 8.8 Proyectos

Abre **Inventario → Proyectos** en el menú lateral o en las pestañas. Busca por código, nombre o coordinador y toca la tarjeta para ver la ficha. Primero aparecen los proyectos **En campo**, luego los **Activos** y por último los **Cerrados**. Dentro de cada estado se ordenan por código. Toca la flecha de cada parte de la ficha para abrirla.

Solo la **Jefe** y el **Administrador** pueden crear, editar y cerrar proyectos. En **Nuevo proyecto**, escribe un código único de 3 a 12 letras, números o guiones. Se guarda en mayúsculas y queda fijo aunque cambies el nombre. Indica las fechas de inicio y fin, y elige Activo o En campo. Puedes dejar vacíos el cliente, la sede y el coordinador. Al asignar un coordinador se guarda su correo y se activa su confirmación en las compras del proyecto.

Como **Coordinador de proyecto**, en **Inicio** ves cuántas cotizaciones esperan tu confirmación. En **Inventario → Lo que me toca** aparecen esas compras, tus pedidos en curso y el gasto frente al presupuesto de cada proyecto a tu cargo. Puedes consultar también tus proyectos cerrados.

- **Pedido** muestra quién pidió material, para qué, cuánto y en qué estado quedó.
- **Comprado** muestra compras, valores y estado. **Entregado** detalla las salidas de bodega.
- **Pendientes** reúne pedidos en espera y compras por autorizar, comprar, recibir o revisar.
- **Gasto vs presupuesto** suma lo pagado, lo autorizado aún sin pagar y el valor de las salidas, excluidos los traslados. Al registrar el pago, el valor real reemplaza al autorizado. Las compras pendientes de autorización y las rechazadas quedan fuera. Cada salida usa el costo registrado en el kárdex. Si falta el valor de una salida antigua, los perfiles que ven precios pueden calcularlo con el costo actual. En la vista del Coordinador de proyecto, las salidas sin valor registrado quedan fuera de la suma. Si asignas al mismo proyecto una compra para reponer bodega y la salida de ese material, se suman ambas. Usa «Oficina / sin proyecto» para la reposición general.
- Con presupuesto, la barra avisa en ámbar desde el **80 %** y en rojo desde el **100 %**. Si dejas el presupuesto vacío o en cero, ves el gasto sin alertas. En la demo, Ruta Alta lleva $2.202.000 de $2.500.000.

**Cerrar proyecto** pide confirmación. El proyecto conserva su ficha e historial y deja de ofrecerse en operaciones nuevas. En **Consultar** y **Resumen** los registros enlazados se agrupan por el código con el nombre actual. Los registros antiguos sin código se consultan por el texto que tenían.

---

## 9. Equipos

**Para qué sirve:** llevar el control de computadores y otros equipos (portátiles, monitores, GPS, cámaras, celulares, etc.): dónde está cada uno, quién lo tiene, cuándo tuvo mantenimiento y backup, y las **actas firmadas** de cada entrega.

**Estados de un equipo:** **En bodega · Asignado · En Recibidos** (devuelto, pendiente de mantenimiento) y **De baja** (retirado para siempre: sale de las cifras y de la lista, y su hoja de vida queda en la sección **«De baja»**).

### 9.1 Quién hace qué

| Rol / nivel | Qué hace en Equipos |
|---|---|
| **Encargado de equipos** (Fabián Barbosa) | **Entrega** equipos con un acta firmada, **recibe** devoluciones, hace **mantenimiento y backup**, **registra equipos nuevos**, anota su **compra y garantía**, **pide la baja** de un equipo y corrige actas con problema. |
| **Soporte** (Ángel Ortiz) | **Recibe y revisa** lo que registra el Encargado, programa tareas en la **Agenda** (mantenimiento, backup, revisión) y **verifica equipos** con el escáner. Con el permiso extra «actas» **revisa las actas** (nunca las suyas). |
| **Jefe** | Todo. Revisa actas, programa tareas, verifica equipos y **aprueba las bajas** (o las da directas). |
| **Gerente** | Solo ver: Resumen, Equipos, Actas, Personas. |
| **Quien tenga «Solo ver»** | Mira, no cambia nada. |
| **Los demás** | No ven Equipos (a menos que la Jefe se lo dé). |

### 9.2 Las pestañas de Equipos
- **Lo que me toca:** tareas pendientes de la persona.
- **Equipos:** la lista de equipos con tarjeta más simple: **código grande** (serial), estado con color (**En bodega**, **Asignado**, **En Recibidos**, **De baja**), **sede** y **quién lo tiene**. Cada tarjeta trae el botón principal según el estado (**«Entregar»** si está en bodega o **«Recibir»** si está asignado) y un menú **«Más»** con el resto (hoja de vida, mantenimiento, backup, compra y garantía, baja, cambiar de sede o programar tarea). Arriba del listado está el resumen por sede (para quien ve las 3) y los filtros en lista desplegable (Sede y Tipo: toca la lista; también puedes escribir para buscar). La línea **«Filtro: …»** dice qué filtro está puesto y tiene su botón **Quitar**. Si no hay resultados, sale **«Quitar filtro»**. (El mismo desplegable con buscador se usa en toda la app para escoger entre opciones: bodega, categoría, estado, sede, período, orden e historial; solo las pestañas de sección siguen como navegación.)
- **Cómo se reconoce cada equipo (idea traída de la app de Equipos y Entregas):**
  - Cada equipo lleva una **placa con el icono de su tipo**, cada familia con su color (portátil y monitor en tinta; celular y tableta en ámbar; GPS en pizarra; video beam y antena en verde; cámara, bafle y radio en sol; impresora, disco y otros en gris), y en la esquina la **insignia de la marca**: el logo de Dell, HP, Lenovo, Samsung, Motorola, Epson, Garmin, Seagate, Acer, Asus, Apple, Nikon, Fujifilm, Kyocera, TP-Link, Ubiquiti y otras (26 en total); si la marca no tiene logo, sus iniciales (Canon sale «CA» y WD sale «WD»: esas dos marcas no están en la colección libre de logos). Los logos vienen en `marcas.js` (Simple Icons, uso libre) y funcionan sin internet.
  - La placa sale en la lista, en **Lo que me toca** (Recibidos, Agenda y bajas), en la **hoja de vida** (ficha grande arriba), en **Personas** (la placa de cada equipo que tiene) y en el **acta de entrega** (al marcar qué equipos se entregan). El buscador de arriba (Ctrl+K) también muestra el icono del tipo.
  - Cada tarjeta dice el **último mantenimiento y hace cuánto** (en rojo si pasan 6 meses; «Sin mantenimiento anotado» en ámbar) y, si está en Recibidos, **cuántos días lleva ahí** (en rojo desde 3 días).
- **Buscar, filtrar y agrupar** (barra con tres listas desplegables):
  - **Buscador:** por palabras sueltas y sin tildes («thinkpad jorge» encuentra el ThinkPad de Jorge) y por serial sin guiones («demo0005» o «0005»). Busca en serial, tipo, marca, modelo, persona, proyecto, sede, estado y observaciones. El botón del lado escanea el serial.
  - **Tipo:** todos los tipos o uno solo, con su cuenta.
  - **Mostrar:** Todos, Asignados a personas, En bodega, En Recibidos, Mantenimiento de hace 6 meses o más, Sin mantenimiento anotado, Con tareas en la agenda, Garantía que vence en 30 días, Sin verificar en 6 meses y Con baja pedida (solo salen las opciones que tienen equipos). Es el mismo filtro de las cifras del tablero: tocar «En bodega» arriba cambia «Mostrar», y al revés.
  - **Agrupar por:** Tipo de equipo (lo normal), Dónde está, Persona, Marca, Último mantenimiento, Sede (solo quien ve las 3 sedes) o Todo junto. Cada grupo es una **parte plegable** con su placa o el logo de la marca, la cuenta y cómo están sus equipos («3 asignados · 2 en Recibidos»). Lo escogido se recuerda en el teléfono; un grupo plegado se queda plegado mientras la app esté abierta.
- **Actas:** las actas de entrega con su revisión, con **buscador** (persona, serial o número de acta).
- **Agenda:** mantenimientos y backups programados, en grupos: **Atrasadas** (en rojo, solo si hay), **Esta semana** (hasta el domingo) y **Después**. Las ya hechas están plegadas en **«Ver hechas»**.
- **Personas:** quién tiene qué equipo, con **buscador** (nombre, cédula o serial).
- **Resumen:** solo la Jefe y los Gerentes. Trae selector de período (**Este mes**, **Mes anterior**, **Semana de la reunión**, **Últimos 3 meses**, **Un día** y **Escoger fechas**), botón **«Filtrar»** hacia Consultar y **todo se puede tocar** para ver el detalle, saltar a **«Ver en Consultar»**, abrir cada equipo o acta y descargarlo en Excel con **«Descargar este detalle»**.
  - **Tarjetas tocables:** Equipos (hoy), Actas del período (entregas y devoluciones), Actas por revisar (hoy) y Agenda (hoy).
  - **Dos gráficas con listas desplegables** (toca la lista; también puedes escribir para buscar; 5 primeras barras y **«Ver todos (n)» / «Ver menos»**): **Equipos por** (Tipo · Sede · Estado · Persona asignada · Proyecto) y **Atención** (Garantías que vencen en 90 días · Sin mantenimiento > 6 meses · Sin verificar > 6 meses), además de la lista rápida de garantías que vencen en 30 días.
- **Consultar** (Jefe, Gerente y TI: Soporte y Encargado, respetando la sede de cada uno): filtra entregas, devoluciones, mantenimientos, backups, tareas y bajas por fechas, sede, equipo, persona, proyecto o tipo de equipo, muestra totales y la historia de un equipo. Ver capítulo 22.

### 9.2.1 Baja, verificación y garantía de cada equipo
- **Baja (dar de baja un equipo).** Los motivos son **dañado sin arreglo, robado, perdido u obsoleto**, y siempre lleva una **nota** (qué pasó, al menos unas palabras).
  - El **Encargado la pide** (botón **«Pedir la baja»** en la hoja de vida de un equipo que está en bodega o en Recibidos). El equipo **sigue donde está** y ya no se ofrece para entregar. A la Jefe le llega un aviso y le sale **«Bajas por aprobar»** en «Lo que me toca».
  - **Solo la Jefe la aprueba** («Aprobar la baja») o **no la aprueba** («No aprobar», diciendo por qué; la solicitud se quita y el equipo sigue igual). La Jefe también puede darla **directa** («Dar de baja»). Soporte y los demás no pueden darla de baja (lo impiden las reglas de Firebase). «Jefe» aquí es el **rol** Jefe: quien solo tenga el permiso «jefe» en Equipos con otro rol pide la baja como Encargado. Un equipo con la baja pedida no se entrega hasta que la Jefe decida.
  - **Un equipo asignado no se da de baja:** primero se recibe (devolución).
  - Ya de baja, el equipo **sale de las cifras**, ya no se entrega ni se cambia, y las tareas pendientes de la Agenda se cierran. Su hoja de vida (con motivo, nota, quién la pidió y quién la aprobó) queda en **«De baja (N)»** al final de la lista de Equipos («Ver los de baja»). **No hay botón para reactivar** un equipo dado de baja: la baja es definitiva (si fue un error, se corrige a mano en la consola de Firebase).
- **Verificar equipos** (Soporte y la Jefe). Botón **«Verificar equipos»** en «Lo que me toca» y en Equipos. Se escoge qué se va a revisar (**los de bodega y Recibidos**, **los asignados** o **todos**) y se **escanean uno tras otro** hasta cerrar la cámara (o se escribe el serial y se toca Enter). La pantalla dice en vivo **«Verificados 18 · Sin encontrar 2»**, con la lista de los que faltan. **«Guardar la verificación»** deja en cada equipo escaneado la **fecha de hoy y quién lo verificó** (no agrega líneas al historial). Los de baja no se verifican. Se guardan hasta 400 de una vez.
- **Compra y garantía** (opcional). Botón **«Compra y garantía»** en la hoja de vida (Encargado y Jefe), al **registrar un equipo nuevo** y en la **base de datos en Excel**: fecha de compra, garantía hasta, proveedor y costo. La garantía no puede terminar antes de la compra. Cuando una garantía vence en 30 días o menos, sale una etiqueta en la tarjeta del equipo y en el Resumen.

### 9.3 El acta virtual
1. El Encargado toca **«Entregar»** y escoge a quién y qué equipos.
2. Escribe el nombre y la cédula de quien recibe. Busca el proyecto y selecciónalo para que el acta complete el código. Para uso general elige **Oficina / sin proyecto**. Añade los demás elementos, como cargador o mouse.
3. **La persona firma en la pantalla.**
4. Queda un acta con **número** (ac1, ac2…).
5. **Soporte** (con permiso de actas) o la **Jefe** la **revisa**: queda «Revisada» o «Con problema». **Nadie revisa lo suyo.**
6. Si hay un problema, el Encargado **corrige** y vuelve a revisión.
7. Al devolver, se agrega la **devolución con su firma** a la **misma acta**.
8. **Las actas no se borran** (solo la Jefe).

### 9.3.1 Escanear el serial con la cámara
**Lector continuo (Fase 2 de mejoras).** En **Verificar equipos**, el botón **«Escanear equipos»** abre la cámara **una sola vez** y deja escanear uno tras otro: arriba de la cámara sale el contador **«Verificados X · Faltan Y»**, una píldora con lo último leído (**verde** = verificado, **amarillo** = ya estaba o está fuera de lo que escogiste, **rojo** = no existe o está de baja), y el botón **«Terminar (X)»**. Cada lectura **suena (pitido corto) y vibra**; el mismo serial no se vuelve a leer hasta 2,5 segundos después. El avance de la verificación **queda guardado en el teléfono un día** (se puede cerrar y seguir), cada equipo se puede quitar con la **×**, y si son más de 400 se guardan en varios lotes.
En **Registrar equipo nuevo** hay un botón **«Escanear»** junto al serial: lo escribe tal cual (si es muy largo o ya existe, lo avisa).
Detalles del lector: el último zoom usado se recuerda (ya no abre siempre en 2×); al cambiar de lente se suelta la anterior y dice «Cámara 2 de 3»; la linterna solo sale si esa lente la tiene; **Escape** cierra el lector sin cerrar lo que hay detrás; un serial real que empieza con «SN» (SN8472910) ya no pierde esas letras; con una foto muy grande se lee más rápido; y el lector queda guardado para abrir **sin internet** (el service worker lo guarda la primera vez que se usa).
El **Encargado de equipos** puede tocar el botón de **códigos de barras** que está junto al buscador de Equipos: la cámara lee el código o QR del serial y abre la hoja de vida de ese equipo (si no existe, lo dice y deja el serial escrito en el buscador). También hay **«Escanear un equipo»** en la **Entrega** (marca el equipo y abre sus observaciones; si lo tiene otra persona, dice quién) y en la **Devolución** (marca el equipo que llega; si es de otra persona, cambia la lista a su nombre). La primera vez el navegador pide permiso para la cámara. Si no sirve, queda **Tomar foto** o **Escribir a mano**. Funciona sin internet.

---

## 10. Vehículos

**Para qué sirve:** la hoja de vida de cada carro (placa, marca, modelo, año, kilometraje, **SOAT** y **técnico-mecánica**), las **novedades** (daños, llantas, choques) y las **salidas y llegadas** con fotos.

**Estados de un carro:** Disponible · En uso · En taller.

### 10.1 Quién hace qué

| Rol / nivel | Qué hace en Vehículos |
|---|---|
| **Conductor** (Oscar Farfán) — nivel «Reporta» · **solo ve SU carro** (el ABC 123: lo asignado a él), sus novedades, tanqueos, salidas y reservas; no ve los costos en pesos ni «Reportes». Los otros conductores de la demo (Rafael Ospino y Hernán Brito) son inventados y solo figuran como nombres en sus carros. | **Reporta novedades** (siempre con foto), **registra la salida y la llegada** del carro (con 5 fotos, kilometraje y combustible), **pide un carro** para un viaje y ve los viajes que le aprobaron. Confirma **su** viaje. |
| **Transporte** (Wilson Muñoz) — nivel «Autoriza» (**Bodega ya no tiene Vehículos**) | **Aprueba o rechaza los pedidos de carro** (nunca el suyo), **asigna el conductor**, revisa las novedades (costo y nota), actualiza los documentos, manda al taller, lleva el **plan de mantenimiento**, registra tanqueos y ve **Resumen y Reportes**. **NO registra salidas ni llegadas** (aprueba, no ejecuta): las registra el Conductor de ese carro o la Jefe, o quien la Jefe le dé la función **«Registra salidas y llegadas de cualquier carro»**. También puede pedir un carro (lo decide otra persona). |
| **Consulta** (revisoría) — nivel «Solo ver» | **Resumen y Reportes** (con pesos), Carros, Novedades y Tanqueos, y baja el Excel del historial. Sin «Lo que me toca» ni botones de trabajo. |
| **Jefe** | Todo. |
| **Gerente** | Solo ver: Resumen, Reportes, Carros, Novedades, Tanqueos. |
| **Consulta** y quien tenga «Solo ver» | Solo mirar. |

### 10.2 Las pestañas de Vehículos
- **El Conductor** tiene **Lo que me toca, Mi carro, Novedades, Tanqueos y Resumen** (de su carro: kilómetros del mes, tanqueos, rendimiento y papeles, sin pesos). Si todavía no tiene carro, dice «Todavía no tienes un carro asignado. Pídeselo a Transporte».
- **Quien ve todos los carros** (Transporte, Bodega, la Jefe, Gerentes y Consulta) tiene arriba de Carros, Novedades, Tanqueos, Resumen y Reportes la lista desplegable **«Ver»** (**Todo junto**, **Por carro** o **Por conductor**; toca la lista, también puedes escribir para buscar). Por defecto es «Por carro»; cada grupo trae su cuenta y su subtotal (costo o galones) y se puede plegar. El teléfono recuerda la opción.
- **Lo que me toca**, **Carros**, **Novedades**, **Tanqueos**. En «Lo que me toca» de Transporte, Bodega y la Jefe sale **«Mantenimientos por hacer»**, y todos los que reportan tienen el botón **«Registrar tanqueo»**.
- En **Carros** hay un **buscador** (placa, marca, modelo o conductor) y la lista desplegable **«Estado»** (**Todos los carros**, **Disponible**, **En uso**, **En taller**, **Documentos y mantenimientos**, cada uno con cuántos hay; toca la lista, también puedes escribir para buscar). Se suma al buscador y a las cifras de arriba (tocar «En uso» arriba o escogerlo en la lista es lo mismo). Si no hay resultados, sale **«Quitar filtro»**.
- **Tanqueos** lista los últimos 40 (el más nuevo primero), cada uno con la foto del recibo, y avisa cuántos tienen consumo raro.
- **Resumen**, **Consultar** y **Reportes** (Transporte, Jefe, y solo ver para el Gerente y Consulta; el Conductor no ve Consultar). El Resumen trae selector de período (**Este mes**, **Mes anterior**, **Semana de la reunión**, **Últimos 3 meses**, **Un día** y **Escoger fechas**), botón **«Filtrar»** hacia Consultar y **todo se puede tocar** para abrir el detalle, saltar a **«Ver en Consultar»**, abrir la hoja de vida de cada carro y descargarlo en Excel con **«Descargar este detalle»**:
  - **Tarjetas tocables:** Costo total de los carros (detalle por carro), Costo de novedades (lista), Carros (hoy), Documentos por vencer o vencidos (hoy, con fechas) y Salidas del período.
  - **Dos gráficas con listas desplegables** (toca la lista; también puedes escribir para buscar; 5 primeras barras y **«Ver todos (n)» / «Ver menos»**): **Uso** (Km por carro · Km por conductor · Salidas por sede) y **Costos** (Costo por carro con desglose de novedades, mantenimientos y combustible · Tanqueos por carro · Novedades por tipo), más «Carros para las próximas reuniones». Con «Por conductor» arriba muestra además el reparto por conductor y mantenimientos aparte. Reportes lo trae por período (este mes, 3 meses o todo). En **Consultar** se filtran salidas, tanqueos, novedades, mantenimientos y reservas con totales y la historia de un carro (ver capítulo 22).

### 10.2.1 Pedir un carro (viajes que no son reuniones)
Para un viaje que no es una reunión (por ejemplo, llevar documentos a Maicao o recoger material) se **pide un carro** desde **«Lo que me toca»** con el botón **«Pedir un carro»**. Lo pueden pedir quienes tienen **nivel de trabajo en Vehículos**: el Conductor, Transporte y la Jefe. Quien solo ve (Gerente, Consulta) o no tiene Vehículos no lo pide; si hace falta, la Jefe le da el nivel «Conductor» o la función **«Puede pedir un carro»** (sirve si la persona ve Vehículos).
1. **Se pide:** el día (desde hoy hasta 90 días), la hora, a dónde va y para qué. Al elegir el día la hoja dice **cuántos carros hay libres ese día**. Les llega el aviso a la Jefe y a Transporte.
2. **Se aprueba:** en **«Carros por aprobar»** (Transporte y la Jefe) se toca **«Aprobar y escoger carro»** y se escoge el **carro** y el **conductor**. Solo salen los carros **libres ese día**: que no estén en el taller, con el **SOAT y la técnico-mecánica al día ese día**, y sin otra reserva ni **reunión** (los carros que la Jefe autorizó para una reunión ese día no salen, y al revés: un carro reservado no sale para una reunión). Un pedido de una **fecha que ya pasó** no se aprueba (solo se rechaza). O se **rechaza** diciendo por qué.
3. **Nadie decide lo suyo:** quien pidió un carro no lo aprueba ni lo rechaza (lo hace otra persona); su pedido sale en **«Mis pedidos de carro»**, donde puede **cancelarlo** mientras espera respuesta.
4. **El conductor** ve el viaje en **«Mis viajes con carro reservado»** (en «Lo que me toca»). El día del viaje aparece **«Registrar salida»** (si el carro está disponible) y, al salir, **«Registrar llegada»**. La **salida y la llegada quedan ligadas a la reserva**; al llegar, la reserva sale de la lista.
5. **Cancelar:** quien pidió cancela su pedido mientras no lo han respondido; Transporte y la Jefe cancelan también una **reserva aprobada** (el carro queda libre otra vez) mientras el carro no haya salido. Se avisa al conductor.
- **Lo que revisan las reglas de Firebase:** que quien pide tenga nivel de trabajo, que el pedido nazca «pedido» a su nombre y con su correo, que nadie decida lo suyo y que el carro exista, no esté en el taller y tenga los papeles vigentes ese día. Que **no haya dos reservas o reuniones con el mismo carro el mismo día** lo revisa la app (las reglas no pueden contar documentos): si dos personas aprueban al mismo tiempo, podrían chocar; la segunda verá el cambio al abrir de nuevo.
- Lo reservado se cuenta por **día completo** (la hora es para avisar al conductor): igual que en las reuniones, un carro reservado un día no sale para otra cosa ese día.
- El Excel de **Vehículos > Reportes** trae la hoja **Reservas** (fecha, hora, destino, carro, conductor y cómo terminó).

### 10.2.2 La hoja de vida: «Quién lo ha tenido» y el historial completo
La hoja de vida de cada carro ya no muestra solo 8 líneas: al final trae **«Quién lo ha tenido»** (por conductor: veces, km recorridos y última vez; «Lo tiene ahora» si lo tiene) y el **«Historial completo»**: historial del carro, cada salida y llegada («Salió con Oscar Farfán»), novedades reportadas y revisadas, tanqueos y reservas aprobadas o canceladas. Filtros (en un desplegable **«Mostrar»**, al ser 7 opciones): **Todo · Viajes · Mantenimiento y llantas · Novedades · Combustible · Papeles y taller · Reservas**. Cada línea muestra **la fecha y la hora de Colombia** (por ejemplo «3 dic, 8:30 p. m.»; el año solo sale si no es el actual; si el registro es viejo y solo trae el día, muestra solo el día) y «hace cuánto»; las reservas también guardan la hora en que se aprobaron o se cancelaron. Orden: **«Lo más nuevo primero»** o **«Desde el comienzo»**; dice «N registros desde el …» y va de 30 en 30 («Ver más»). El botón **«Bajar el historial en Excel»** (Jefe, Transporte, Bodega y Gerente) baja todo sin filtro. **Se arma en pantalla con datos que ya existen: no escribe nada nuevo**, así que las reglas de Vehículos no cambiaron. No salen las reservas rechazadas o canceladas antes de aprobarse (no tenían carro). El mismo estilo de historial ya está en Equipos e Inventario.

### 10.3 Reglas que se cumplen
- **Novedad:** siempre con **foto** (tomada con la cámara de la app, ver 10.4). Tipos: llanta, choque, rayón, mantenimiento, otro. El conductor **no puede poner costo**; lo pone quien la revisa.
- **Salida y llegada:** 5 fotos (frente, atrás, izquierda, derecha, llantas), que se pueden tomar **seguidas** con «Tomar las 5 fotos seguidas». El **kilometraje nunca baja** (y no puede subir más de 3.000 km de una vez).
- **Revisión antes de salir (preoperacional).** Son **15 puntos** y cada uno se marca **«Bien» o «Mal»** (empiezan sin marcar, para que nadie pase de largo): **lo más importante** (frenos, llantas, luces, dirección) y **lo demás** (nivel de aceite, nivel de agua, líquido de frenos, cinturones, pito, espejos, limpiabrisas, extintor vigente, botiquín, kit de carretera, llanta de repuesto). Encima de la lista hay dos botones rápidos —**«Todo bien»** (marca los 15 en Bien para cambiar solo los que fallen) y **«Limpiar»** (desmarca todo)— junto al contador **«Faltan N de 15 puntos»**, que se actualiza al instante. Sin marcar todos no se puede registrar la salida.
  - Si **algo de lo más importante está «Mal»**, sale el aviso **«Este carro no debe salir»** y el botón pasa a **«Reportar y no salir»**: se cuenta qué falla, se toma **una foto** del problema y queda una **novedad** sin revisar; se avisa a la Jefe, Transporte, Bodega y Gerente. El carro **no sale** (no hacen falta el kilometraje ni las 5 fotos).
  - Si es algo de **lo demás** (por ejemplo, el pito), la salida se puede registrar, pero hay que **contarlo en observaciones** y se avisa a la Jefe y al Gerente.
  - **En la llegada** la misma lista es **opcional** (se marca solo lo que se note) y también trae los botones **«Todo bien»**, **«Limpiar»** y el contador.
  - La hoja de vida y el Excel de «Salidas y llegadas» dicen cómo salió y cómo llegó cada carro por grupo («Críticos: bien», «Otros: 2 mal (pito, botiquín)»). Las salidas viejas, que solo traían 4 casillas, se siguen leyendo.
  - La lista es la del plan: **no hay un formato oficial único** (el PESV de la Resolución 40595 de 2022 deja que cada empresa arme el suyo, y los extintores, botiquines, kit de carretera y llanta de repuesto salen del Código de Tránsito, sin confirmar con el texto de la ley). Si Transporte entrega su formato, se cambia la lista en `vehiculos.js` (`REV_CRITICOS` y `REV_OTROS`).
- Un carro **solo sale** si no está en el taller y tiene el **SOAT y la técnico-mecánica al día**: la app y las reglas lo revisan también al registrar la salida (en una llegada no se bloquea).
- **Avisos de documentos:** cuando un documento está por vencer o vencido, avisan la Jefe y Transporte.
- **Plan de mantenimiento de cada carro** (en su hoja de vida). Cada carro puede tener hasta **10 tareas** (cambio de aceite, alineación, pastillas de freno…). Cada tarea se pone **cada cuántos km, cada cuántos días, o las dos** (lo que llegue primero), con cuándo se hizo por última vez.
  - Cada tarea está **«Al día»**, **«Pronto»** (faltan 500 km o menos, o 15 días o menos) o **«Toca ya»** (ya se pasó el km o la fecha). Ejemplo: aceite cada 5.000 km, el último a los 40.000 km y el carro va en 44.700 → faltan 300 km: **Pronto**.
  - **Quién lo maneja:** Transporte y la Jefe agregan tareas, las marcan **«Hecho»** y las quitan. El Conductor y quien solo consulta lo **ven**, pero no lo cambian (las reglas de Firebase también lo impiden).
  - **«Hecho»** pide el **kilometraje** (si es mayor que el del carro, el carro sube a ese kilometraje), la **fecha** (no puede ser de mañana), el **costo** y una nota; la tarea queda al día y el **historial** del carro guarda la línea («Mantenimiento hecho: Cambio de aceite (62.900 km, …, costó $ 210.000)»).
  - Lo que está por tocar o ya tocó aparece en **«Mantenimientos por hacer»** (los que ya tocan, primero), en la tarjeta del carro en **Carros** y en la cifra de arriba, que ahora se llama **«Documentos y mantenimientos»** (suma los documentos por vencer o vencidos y los mantenimientos por hacer). En la lista **«Estado»** de Carros, escoger **«Documentos y mantenimientos»** (toca la lista; también puedes escribir para buscar) filtra los carros con algo de eso.
  - El Inicio sigue contando solo documentos (SOAT y técnico-mecánica).
- **Tanqueos y costo por carro.** Cada vez que un carro echa combustible se registra un **tanqueo** (botón «Registrar tanqueo» en «Lo que me toca», en Tanqueos y en la hoja de vida): **carro, kilometraje, galones** (con decimales, por ejemplo 12,5), **lo que se pagó** en pesos, si **llenó el tanque** y la **foto del recibo** (obligatoria, JPEG pequeña). Lo registran el Conductor, Transporte, Bodega y la Jefe, siempre a su nombre; **no se editan ni se borran después** (solo la Jefe puede corregir). El Gerente y quien solo consulta lo ven.
  - **Revisiones del formulario:** el kilometraje no puede ser menor que el del último tanqueo de ese carro ni pasarse 3.000 km del que tiene el carro; el precio por galón que sale de dividir lo pagado entre los galones tiene que estar entre $ 5.000 y $ 40.000 (para atrapar un cero de más o de menos).
  - **Cuánto rinde:** se calcula **de un tanque lleno al siguiente**: los km recorridos entre los galones echados desde el primero. Si en medio hubo un tanqueo que no llenó el tanque, sus galones se suman al siguiente lleno. Si dos tanques llenos quedan con el **mismo kilometraje**, el segundo no cierra tramo y sus galones también se suman al siguiente. Por eso importa dejar la marca «Llené el tanque» bien puesta. Sale «Rindió 26,4 km por galón · el combustible costó $ 495 por km» en cada tanqueo que cierra un tramo, y el promedio en la hoja de vida del carro.
  - **Consumo raro:** si un tramo rinde **más de 25 % menos** que el promedio de los tramos anteriores del mismo carro (hacen falta al menos 2 tramos anteriores), el tanqueo sale marcado y la app avisa a **Transporte y la Jefe**. No prueba que haya robo: puede ser una ruta de subida, carga o un error al anotar el kilometraje; sirve para preguntar.
  - **Costo total de un carro** = novedades revisadas con costo + mantenimientos «Hecho» con costo + combustible. Cada «Hecho» del plan guarda su costo (hasta 12 por tarea) para poder sumar cualquier periodo; los planes hechos antes de esta versión solo tienen el último.
  - El tanqueo **no sube el kilometraje del carro**: eso lo hacen las salidas y llegadas.
- Las salidas y llegadas **no se cambian después**.
- Si un carro de una reunión ya salió, hay que registrar su llegada antes de reasignarlo.

---

### 10.4 Fotos con la cámara del teléfono y sello (fecha, hora y lugar)
Las fotos de **novedades, recibos de tanqueo, salidas y llegadas, la foto del problema, la factura de una compra y la lista firmada de un acta** usan primero la **cámara normal del teléfono** (para conservar su nitidez y enfoque) y luego les dibujan el sello:
- **Primera opción (cámara del teléfono):** al tocar **«Tomar foto»**, la pantalla arranca buscando el GPS y ofrece el botón grande **«Tomar foto»**, que abre la cámara nativa del teléfono (`capture="environment"`). Al volver, la app endereza la orientación de la foto, la reduce al tamaño adecuado, lee su fecha real (por el **EXIF** del JPEG o la fecha del archivo) y dibuja abajo la franja oscura con el sello:
  - Si la foto tiene **menos de 3 minutos** → se guarda con `origen: 'telefono'` y el sello dice **«Tomada con la cámara del teléfono»** más las coordenadas GPS disponibles.
  - Si es **más vieja** (por ejemplo, escogida de la galería) → se guarda con `origen: 'archivo'`, sin ubicación, y el sello dice **«Foto de la galería, no se tomó en el momento»** con la fecha original de la foto.
- **Serie guiada de 5 fotos (salida y llegada):** el botón **«Tomar las 5 fotos seguidas»** muestra una pantalla guía (**«Foto 1 de 5: Frente»** … **«Foto 5 de 5: Llantas»**) con las **miniaturas** ya tomadas (tocar una miniatura permite repetir solo esa foto) y busca el GPS una sola vez para toda la serie. Si sales con fotos ya tomadas, avisa antes de descartarlas.
- **Segunda opción (cámara de la app):** debajo del botón principal queda **«Usar la cámara de la app»**, que abre la cámara en vivo con mayor resolución, enfoque continuo si el teléfono lo soporta y foto real con `ImageCapture.takePhoto()` cuando el navegador la ofrece (y si falla, explica cómo dar permiso o volver a la cámara del teléfono).
- **Tamaños y calidad:** las fotos sueltas (novedad, tanqueo, factura, acta, problema) se guardan hasta **1600 px** (por debajo del límite de Firebase con margen); las 5 fotos de una salida o llegada se guardan hasta **1280 px** y cada una por debajo de **170.000 caracteres** para que las 5 juntas quepan sin problema en un documento de Firebase. La compresión baja la calidad JPEG en pasos (0,85 → 0,5) antes de achicar el tamaño.
- **El GPS es opcional.** La píldora de la cámara dice «GPS buscando…», «GPS ±15 m» (verde), o por qué falta (sin permiso, sin señal, sin GPS). La foto **nunca se bloquea** por el GPS.
- **Qué se ve después:** bajo la foto aparece la píldora **«Cámara del teléfono»** (si aplica), **«GPS ±12 m»** (o **«Sin GPS»**), el enlace **«Ver en el mapa»** (abre OpenStreetMap en otra pestaña solo al tocarlo) o **«Foto de la galería: no se tomó en el momento»**. Si la foto se guardó **más de 10 minutos después** de tomada, sale el aviso de diferencia de hora.
- **Qué se guarda:** junto a la foto, `fotoInfo` (cuándo, latitud, longitud, precisión, estado del GPS y `origen`: `telefono`, `camara` o `archivo`) y `servidorEn` (hora del servidor de Firebase). Las reglas de Firebase (`fotoInfoOk`) revisan los dos.
- En la demo todas las coordenadas de los datos de ejemplo son **inventadas** (cerca de 11,5 y -72,9).

## 11. Reuniones

**Para qué sirve:** organizar las reuniones con comunidades. Llegan por **correo**, un **agente** las lee, la **Jefe** revisa y reparte, y **cada persona hace su parte**.

### 11.1 El camino de una reunión
1. **Llega un correo** al Gmail de prueba (en la demo hay 4 de ejemplo) y aparece en **Reuniones > Correos**.
2. La **Jefe** lo abre y el **agente lo lee** (con Gemini; si no está conectado, usa una respuesta de respaldo). El agente dice qué entendió. Si Gemini no responde, la pantalla dice el motivo real y reintenta hasta un minuto y medio; si la clave de Gemini no sirve, no reintenta y usa el respaldo en seguida diciendo por qué. El motivo también queda en Cloudflare > Workers > agente-demo > Logs.
3. Según el correo, puede ser: **reunión nueva**, **datos que faltaban**, **cambio de fecha**, **cancelación** u **otro**.
4. La **Jefe revisa y corrige** lo que haga falta (comunidad, fecha, hora, lugar, personas, camionetas, comida, logística). En **Proyecto**, busca por nombre o código y escoge uno **Activo** o **En campo**, o deja **Oficina / sin proyecto**. El selector también aparece al completar datos o reprogramar. Una reunión antigua conserva el texto del proyecto aunque se haya guardado sin código.
5. En la reunión nueva, la Jefe también escoge **quiénes van**: los profesionales (marcados) y los **coordinadores de proyecto** (sin marcar, salvo el coordinador del proyecto escogido, que se marca solo y cambia si se escoge otro proyecto). Las reuniones que llegan por Excel invitan solo a los profesionales.
6. La Jefe toca **«Crear reunión y repartir»**. Se crean las tareas y llegan los avisos.

### 11.2 Las tareas de una reunión y quién las hace

| Tarea | Quién la hace |
|---|---|
| **Refrigerios / Almuerzo** | **Compras y Bodega informan** qué hay y qué falta. **La Jefe autoriza.** |
| **Carros** | **Transporte informa** qué carros hay libres (Bodega ya no). **La Jefe autoriza** y **escoge el conductor** de cada carro. |
| **Viaje** (una por cada carro/conductor) | **Cada conductor confirma SU viaje**, o dice «no puedo» (y la Jefe escoge otro). |
| **Logística** | **Logística** marca la lista: sonido y micrófono, sillas, mesas, refrigerios recibidos. |
| **Asistencia** (una por cada persona invitada: profesional o coordinador de proyecto) | **Cada quien confirma SOLO la suya** («Voy» o «No puedo»). |
| **Acta y formato diario** | **Administrativo** la registra el día de la reunión o después: asistentes, hora de inicio y cierre, observaciones y foto de la lista firmada (con la cámara de la app). Al guardarla, la reunión queda **«Realizada»**. |

**Importante:** la asistencia y el viaje son **por persona**: un profesional no puede decidir la asistencia de otro, y un conductor no puede devolver el viaje de otro. Cada tarea lleva el correo de a quién le toca.

### 11.3 Las pestañas de Reuniones
- **Lo que me toca**, **Próximas**, **Realizadas y canceladas**.
- **Correos** y **Resumen**: solo la **Jefe** (y la Administrativa «encargada» ve Correos).
- El **Gerente** ve: Resumen, Próximas, Realizadas y canceladas (solo ver).

### 11.4 Quién ve y hace qué en Reuniones

| Rol | Qué hace |
|---|---|
| **Jefe** | Todo: lee correos, reparte, autoriza comida y carros. |
| **Compras** | Informa lo que hay de comida. |
| **Bodega** | Informa lo que hay de comida y de logística (los carros los informa Transporte). |
| **Transporte** | Informa qué carros hay. |
| **Conductor** | Confirma su viaje. |
| **Logística** | Alista la reunión. |
| **Profesional** | Confirma su asistencia. |
| **Administrativo** | Registra el acta. |
| **Administrativo con «Encargada de reuniones»** | Además ve **todas** las tareas y la bandeja de **Correos** (no autoriza nada). |
| **Gerente** | Solo ve las reuniones (sin «Lo que me toca»). |
| **Equipos, Soporte, Consulta, Colaborador, Financiero** | No ven Reuniones (la Jefe se las da con «Solo ver» a quien las necesite). |

---

## 12. Quién es quién: cada persona de la demo y qué hace

Los nombres y cargos son **los reales de tu organigrama (versión 18, febrero de 2023)**. Los correos (`rol.nombre.apellido@example.com`), las cédulas y los casos son **inventados**. Los roles de esta lista **los puse yo** para la demo (y se pueden cambiar con el Excel y la pantalla de Personas y permisos).

**Dónde puse supuestos, no dato de tu archivo:**
- **Andrés Beltrán** es «Auxiliar Administrativo» en tu archivo. Yo le di el rol de **Bodega**, porque no hay bodeguero en el organigrama.
- **Revisor Fiscal** y **Oficial de Cumplimiento** no tienen persona asignada en tu archivo: están como **Consulta** con la nota «(sin persona asignada)».
- **Elkin Bruno y Julio Flórez** son «Profesional logístico HSE» (logística de seguridad y ambiente). Los puse como rol **Logística** (alistan las reuniones). Esa interpretación es mía.
- Hay **más gente en la empresa** que no está en el archivo. Se suma con el Excel.

### Gerencia y control
- **Oscar Muñoz — Gerente general.** Autoriza las compras de más de $5.000.000 y las que pide el Coordinador de compras. **Santiago Valencia y Alejandro Giraldo — Gerentes.** Ven los resúmenes y el detalle de cada compra, y pueden pedir compras. Solo miran Equipos, Vehículos y Reuniones. El flujo de autorización está en la sección 8.2.
- **Revisor Fiscal y Oficial de Cumplimiento — Consulta.** Solo miran inventario y vehículos. No cambian nada ni piden.

### SGI y HSE
- **Margaret Pulido (Coordinador SGI), Milena Bermúdez, Jorge Alberto Pérez y Luis Humberto López — Profesionales.** Piden material y compras. En Reuniones confirman **su** asistencia.
- **Yuliana Murcia (Asistente SGI) — Colaborador.** Pide y ve solo lo suyo. No ve Reuniones.
- **Elkin Bruno y Julio Flórez — Logística.** Piden. En Reuniones alistan lo de la reunión (sonido, sillas, lugar).

### Gerencia de Proyectos
- **Sara Arenas y Nicolás Prado — Coordinadores de proyecto de ejemplo.** Sara lleva **PCN-01 Costa Norte** y **CPV-03 Consulta Previa Valle**. Nicolás lleva **PRA-02 Ruta Alta**. Piden material y compras para sus proyectos, confirman las cotizaciones y revisan el gasto. Son personas inventadas para la demo.
- **Alejandro Giraldo — Gerente.** Igual que los otros dos Gerentes.
- **Viviana Ardila, Natalia Herrera, Edisson Suesca, Camila Santana, Nicolle Quintero, Luisa Quintero, Katherine Betancur, Mauricio Sabogal y Wilson Rodríguez — Profesionales.** Igual que los Profesionales de SGI.

### Abastecimiento
- **Carolina Castillo — Jefe.** Hace todo en la app (ver capítulo 4).
- **Mauricio Giraldo (Coord. Compras) y Fredy Torres (Auxiliar Compras) — Compras.** Registran las compras ya autorizadas (proveedor, valor, factura). Ven todo el inventario. En Reuniones informan lo que hay de comida.
- **Wilson Muñoz (Coord. Transporte) — Transporte.** Revisa novedades y documentos de los carros. En Reuniones informa qué carros hay. Pide material y compras.
- **Oscar Farfán — Conductor.** Reporta novedades, registra salidas y llegadas, confirma su viaje. Pide material y compras.
- **Andrés Beltrán — Bodega (supuesto).** Recibe compras, entrega material, registra entradas, salidas y conteos, y crea y edita artículos. Ya no tiene Vehículos (la Jefe se lo puede dar). Informa la comida y la logística en Reuniones. **Quien registra una compra no la recibe**: otra persona de Bodega o la Jefe.
- **Paola Martínez (Asistente Seguimiento y Control) — Administrativo.** Registra las actas de las reuniones.
- **Solanyi Surquira (Asistente Administrativa) — Administrativo con «Encargada de reuniones».** Registra actas y además ve todas las tareas de reuniones y la bandeja de correos.
- **Iveth Pardo (Recepcionista), Alexander Beltrán (Mensajero) y Giovanna Bohórquez (Servicios Generales) — Colaboradores.** Piden y ven solo lo suyo.

### Gerencia Administrativa
- **Marcela Tamayo (Gerente Administrativa), Osler Monroy, Alejandra Nivia, Melissa Arias y Arturo Tovar (Gestión Humana) — Colaboradores.** Piden y ven solo lo suyo.
- **Ángel Ortiz (Asistente TI) — Soporte con «actas».** En Equipos recibe y revisa; con el permiso revisa las actas (no las suyas). Pide.
- **Fabián Barbosa (Auxiliar TI) — Encargado de equipos.** Entrega con acta firmada, recibe, hace mantenimiento y backup, registra equipos. Pide.

### Gerencia Financiera
- **Adriana Patiño (Gerente Financiera), Nury Acosta (Contador) y Fanny Benavides (Profesional Contable) — Financieros.** Son los **únicos** que ven **todas** las compras, facturas y movimientos del inventario. También pueden pedir. No autorizan ni compran.
- **Andrea Correa (Asist. Contable), Heidy Lorena Castillo (Auxiliar Contable), Harold Beltrán (Asist. Nómina) y Leidy Ramos (Asist. Reembolsables) — Colaboradores.** El apoyo de contabilidad: piden y ven solo lo suyo.

### Lo que hace **cualquier** rol con nivel de pedir
Piden **material** de la bodega y **compras** a su nombre, ven **sus** pedidos y compras, y reciben los avisos que les tocan. Eso incluye casi todos los roles. La excepción es **Consulta**, que solo mira.

---

## 13. Los Excel

### 13.1 Qué Excel hay
| Dónde | Qué baja | Quién lo ve |
|---|---|---|
| **Personas y permisos > Descargar plantilla** | La plantilla de personas | Solo la Jefe |
| **Inventario > Resumen** | Existencias, Movimientos (con Bodega, Traslado: otra bodega, Pedido para y Motivo de la bodega), Compras (con Bodega destino), Proveedores (solo para quien ve esa parte), Pedidos de material (con Bodega pedida, Salió de y Motivo de la bodega) | Quien ve el Resumen |
| **Inventario > un artículo > Kárdex** | El historial de ese artículo, con columna Bodega | Quien ve los movimientos |
| **Vehículos > un carro > Bajar el historial en Excel** | Historial completo del carro y quién lo ha tenido | Jefe, Transporte, Gerente y Consulta |
| **Vehículos > Reportes** | Carros (con costo de mantenimientos, combustible, total y km por galón), Salidas y llegadas, Novedades, Tanqueos, Por conductor | Transporte, Jefe, Gerente, Consulta |
| **Equipos** (botón abajo) | Equipos (con verificación, compra, garantía y motivo de baja) y Actas de entrega (sin cédulas ni firmas) | Quien ve Equipos |
| **Reuniones** (botón abajo) | Reuniones y Tareas | Quien ve Reuniones |

### 13.2 Cómo salen (formato)
Todos con el mismo formato: **título grande en negrilla** arriba, una línea que explica qué es, **columnas en negrilla con fondo de color**, **cada dato en su cuadro**, columnas del ancho justo, **la fila de títulos fija al bajar** y filtros. La plata sale con `$` y miles.

### 13.3 La plantilla de personas
- Trae las personas **ya registradas e invitadas** (en gris, con «Ya registrada» o «Invitada»).
- Trae **2 filas de ejemplo** (en amarillo, «Ejemplo (se ignora)»).
- Debajo, **filas vacías con cuadros** y **listas desplegables** (rol, niveles, permisos extra).
- Hay hojas de **Ayuda** y **Roles**.
- Se agregan las personas nuevas en las filas de abajo y se sube **la misma plantilla**: lo que ya estaba y los ejemplos **se omiten**, y **solo se guarda lo nuevo**.
- El rol y los permisos de quien ya entró **no se cambian por el Excel**: se cambian desde su tarjeta.

> **Estado:** ya está publicada. La librería de Excel (`lib/exceljs/exceljs.min.js`, código de otra gente con licencia MIT) va dentro del repo y se carga solo al descargar.

---

## 14. Seguridad: qué protege la app y qué no

### Qué protege (y se probó)
- **Las reglas de Firebase** son las que mandan: aunque alguien truque la pantalla, Firebase dice que no. Hay **373 pruebas** de esas reglas, incluidas pruebas de ataque.
- **Cada módulo se lee solo con su nivel.** «Sin acceso» no lee nada.
- **Correo confirmado obligatorio** para cuentas propias.
- **El rol lo ponen la invitación o el código**, no la persona.
- **Gerentes y Jefes solo se crean desde la consola de Firebase**, y cada código sirve una vez.
- **La Jefe no puede tocar** a otra Jefe ni a un Gerente.
- **Compras:** nadie autoriza lo suyo; el valor se valida; el historial solo crece; cada decisión deja el correo de quien la tomó; las compras y movimientos no se borran.
- **Bodega:** cada cambio de cantidad deja su movimiento y se guarda junto con la copia sin precios que lee el Coordinador de proyecto.
- **Asistencia y viaje:** cada persona decide solo lo suyo.
- **Avisos de la campana:** llevan la cuenta de quien los crea. Firebase limita la lectura de un aviso personal a su destinatario, con acceso para la Jefe de prueba al reiniciar los datos.
- **Avisos al teléfono:** el servidor (Cloudflare) exige iniciar sesión, saca el rol de la base y limita los avisos por cuenta. Los teléfonos están en Cloudflare, no en Firebase.
- **Clave mínima de 10 caracteres.**
- **Pausar a una persona** la detiene en todos los módulos.
- **Texto limpio:** lo que escribe la gente se muestra sin dejar que se cuele código (probado con ataques).

### El interruptor de las personas de prueba
Las personas de prueba usan una **clave pública**. Cualquiera que la conozca podría entrar con ellas. Por eso:
- La Jefe (con cuenta propia) tiene en **Personas y permisos > Seguridad** un interruptor **«Apagar las personas de prueba»**.
- Apagado, las reglas de Firebase y el servidor de avisos **dejan de aceptarlas**.
- Además se pone `window.PERSONAS_PRUEBA = false` en `config.js` para quitarlas de la pantalla de entrada.
- **Borrar las cuentas de prueba en Firebase NO las apaga** (se pueden volver a crear con la clave pública). Lo que las apaga es **el interruptor**.

---

## 15. Cosas que faltan o se pueden mejorar
**Dicho con claridad, para que no te lleves sorpresas.**

- **App Check** (que solo la app pueda hablar con Firebase) **no está activado**. Hoy lo detienen las reglas.
- **Las reglas se probaron en el emulador**, no con el Firebase real. Hay que pegarlas y probar entrando con cada nivel.
- **Entrar con Google y los correos de confirmación** se probaron con un Firebase falso. Con el real hay que probar con un correo de verdad.
- **El servidor de avisos nuevo** se probó con piezas falsas. Con Cloudflare real hay que crear el KV `AVISOS`, volver a pegar el Worker y volver a activar los avisos en cada teléfono.
- **Los avisos por rol de la campana** aún se pueden cerrar más en Firebase. Los avisos personales ya tienen lectura por correo.
- **Las 3 bodegas, sin probar de verdad:** las reglas nuevas con el Firebase real, los Excel nuevos abiertos en Excel o LibreOffice reales, imprimir la orden de compra en un celular real, el historial con cientos de registros reales y los avisos al teléfono con textos nuevos.
- **Reglas y app se publican juntas:** reglas nuevas con la app vieja = no se crean pedidos ni movimientos; app nueva con reglas viejas = falla «Entregar» desde otra bodega. Además, los **datos de ejemplo versión 26** se recargan la primera vez que entre la Jefe de prueba (se pierde lo cambiado en la demo).
- **La cámara con sello** se probó en el navegador de pruebas con una cámara y un GPS falsos. Falta probarla en teléfonos reales (Android y iPhone): el permiso de cámara, el GPS en la calle, dentro de WhatsApp y sin señal.
- **Pedidos de material con varias líneas** y **préstamo de herramientas** (que queden «por devolver»): no se hicieron.
- **Reuniones:** la Jefe solo puede subir o bajar a «solo ver» o «sin acceso». Logística y acta siguen **por rol** (no por persona).
- **Bodega** es un supuesto mío (Andrés Beltrán).
- **Falta gente** del organigrama real que no estaba en tu archivo.
- **Versión de la librería de Firebase** (10.12.2) es antigua; conviene subirla.
- **OWASP ZAP y Gitleaks** (revisiones de seguridad extra) no se pudieron correr en el entorno.
- **La app real con datos de la empresa** se hará aparte (copia privada y otro Firebase), cuando haya fondos.

---

## 16. Problemas comunes y qué hacer

| Pasa esto | Qué hacer |
|---|---|
| «Tu correo no está en la lista» | El correo no está en el Excel (o es distinto). La Jefe lo agrega, o se le da un código. |
| Se queda en «Confirma tu correo» | Tocar el enlace del correo. Revisar el spam. Hay botón para reenviar. |
| Entró con Google con otro correo | Debe ser el mismo del Excel. |
| «Tu acceso está pausado» | La Jefe le devuelve el acceso (Personas y permisos). |
| El código de un Gerente no sirve | Ya se usó o está mal escrito (mayúsculas y formato `GER-XXXX-XXXX`). Crear otro en `codigosDireccion`. |
| No ves «Personas y permisos» | Entraste como persona de prueba. Entra con tu cuenta propia de Jefe. |
| Un cambio de permiso no se nota | La persona debe cerrar y abrir la app. |
| Firebase «no te deja» hacer algo | Casi siempre: no se pegaron las reglas nuevas, falta confirmar el correo, o la persona no tiene ese permiso. |
| No llegan los avisos al teléfono | Revisar que el Worker diga `"listo":true` y volver a **Activar avisos** en el teléfono. En iPhone, instalar primero la app. |
| La app no muestra lo nuevo | Refrescar fuerte: `Ctrl + Shift + R`. |
| Una compra no se puede autorizar | Puede que la hayas pedido tú (no puedes autorizar lo tuyo) o que le toque a otro (por ejemplo, al Gerente por el monto). |
| Una persona de prueba no puede entrar | Revisa si apagaste las personas de prueba. |
| La cámara de la app no abre | Lee lo que dice la pantalla: casi siempre falta el permiso de cámara (candado junto a la dirección → Permisos → Cámara), la app está dentro de WhatsApp o Facebook (ábrela en Chrome o Safari) o otra app usa la cámara. Se puede seguir con «Usar la cámara del teléfono»; la foto queda marcada «No se tomó en la app». |

---

## 17. Tabla resumen: quién puede qué

**Nivel por defecto de cada rol en cada módulo** (la Jefe lo puede cambiar por persona):

| Rol | Equipos | Inventario | Vehículos | Reuniones |
|---|---|---|---|---|
| **Gerente** | Solo ver | Resumen y todas las compras; **autoriza** | Solo ver | Solo ver |
| **Jefe** | **Todo** | **Todo** (Panorama) | **Todo** | **Todo** |
| **Encargado de equipos** | **Entrega, recibe, mantenimiento** | Pide | No | No |
| **Soporte** | **Recibe y revisa** | Pide | No | No |
| **Compras** | No | **Hace las compras** | No | Informa |
| **Coordinador de proyecto** | Sin acceso | Pide material y compras, confirma cotizaciones y ve el gasto de sus proyectos | Sin acceso | Asiste |
| **Bodega** | No | **Encargada de bodega** | **Sin acceso** | Informa |
| **Transporte** | No | Pide | **Aprueba carros, asigna conductor, documentos y novedades (no registra salidas)** | Informa |
| **Conductor** | No | Pide | **Su carro: salidas, llegadas, novedades y tanqueos** | Confirma su viaje |
| **Logística** | No | Pide | No | **Alista la reunión** |
| **Profesional** | No | Pide | No | **Confirma su asistencia** |
| **Administrativo** | No | Pide | No | **Registra actas** |
| **Colaborador** | No | Pide (solo ve lo suyo) | No | **No** |
| **Financiero** | No | **Ve todo y pide** (no autoriza ni compra) | No | **No** |
| **Consulta** | No | Solo ver | Solo ver | No |

Para saber quién confirma la cotización y quién autoriza la compra, consulta la tabla de la sección **8.2**.

**Quién puede crear cuentas y códigos:**

| Qué | Quién lo hace | Dónde |
|---|---|---|
| Invitar gente (Excel) | La Jefe | Personas y permisos |
| Código de un rol normal | La Jefe | Personas y permisos > Códigos por rol |
| Código de Gerente o de Jefe | **Tú (a mano)** | Consola de Firebase > `codigosDireccion` |
| Cambiar el rol o los permisos de alguien | La Jefe (menos a Gerentes y otras Jefes) | Personas y permisos |
| Cambiar el rol de un Gerente o de otra Jefe | **Tú (a mano)** | Consola de Firebase |
| Apagar las personas de prueba | La Jefe (cuenta propia) | Personas y permisos > Seguridad |
| Cambiar el monto del Gerente | El Gerente (cuenta propia) | Inventario > Resumen |

---

## Mejoras de la etapa de pruebas (plan de 5 fases)
Estas mejoras no cambian cómo se entra ni la seguridad (siguen las personas de prueba y los códigos de rol); solo quitan fallos y pulen el uso.

**Guardar sin trabas**
- Firebase guarda en el **disco del teléfono** (si el navegador no lo deja, usa el modo normal).
- **Conteo físico** y **Excel de Bodega** se guardan en lotes de máximo 5 artículos con movimiento (así no se pasan del límite de Firebase).
- Si dos personas mueven el mismo artículo a la vez, la segunda recibe un aviso («Otra persona movió este artículo…») y **no se guarda nada**: así el kárdex (saldo, valor y costo) no se desajusta. Esos movimientos necesitan señal.
- Las fotos se achican hasta un tope seguro (cotización 110 KB, factura 250 KB, fotos de salida de carros 100 KB) porque Firebase solo guarda 1 MB por documento.
- Al cambiar de persona en el mismo teléfono se borran los datos de la anterior y lo que tenía a medias (vistas previas de Excel, fotos).

**Inventario**
- El nombre de un artículo no se repite aunque cambien tildes, mayúsculas o espacios. Al **editar** solo se manda lo que la persona cambió (no se pisa lo que otra cambió). Hay aviso si se cambia la **unidad** (no convierte la cantidad).
- En la ficha: **Salida** y **Trasladar** solo si hay existencias; **Crear en otra bodega** copia el artículo con sus datos; la Jefe puede **Eliminar artículo** (no si tiene compra o pedido en curso).
- Los **traslados** no cuentan como consumo del mes; las fechas se miran en hora de Colombia; en Movimientos los ajustes que restan llevan «-»; **«Te toca contar hoy»** da hasta 10 por bodega; las tarjetas **«Cómo está cada bodega»** se tocan para ver sus existencias.
- Compras: las líneas 2 a 5 con artículo nuevo dejan escoger unidad y categoría; al recibir, si llega **más** de lo comprado hay que confirmar y no se cierra una compra con 0 en todo; «Lo mío» sale por cuenta (no por nombre); la **Orden de compra** se puede reimprimir ya recibida (con la fecha real y el NIT); el NIT se escribe sin guion y se arregla solo si ya trae su dígito.
- Excel de Bodega: columna **Código** (de barras, distinta del ID), sin números negativos, **Estado** y **Valor en bodega** usan la cantidad real si está escrita; el Excel de Compras no repite una compra ya pedida.

**Equipos y Vehículos**
- Firma con **Deshacer** y **Borrar** (que ya funciona al volver a firmar). Un acta lleva hasta 20 equipos. Al corregir un acta se limpia la nota de revisión y el proyecto se sincroniza con los equipos. Los equipos de ejemplo asignados ya tienen su acta abierta.
- Carros: el **costo** de una novedad acepta «150.000» (o avisa, nunca queda en $ 0 en silencio); las placas en el Excel no se repiten sin importar espacios o guiones; las fotos se abren a **pantalla completa** (con anterior/siguiente en las 5 de salida); la Jefe puede **corregir y borrar tanqueos**; los tramos raros o demasiado altos no estropean el promedio; «Reportar y no salir» pide una foto propia; la revisión dice **«Faltan N de 15 puntos»** con un botón al primero; **«Editar tarea»** del plan conserva lo ya hecho; una tarea que vence hoy dice **«Toca ya»**; un carro con falla grave sin revisar no sale como libre; el mismo conductor no tiene dos viajes el mismo día; las reservas vencidas sin respuesta se cierran solas; la hoja de vida muestra las **reservas próximas**; el Excel de reportes trae la hoja **Reservas**.

**Reuniones y avisos**
- Al reprogramar se borran los informes viejos (pueden informar otra vez); si un conductor dice «No puedo», el carro del otro conductor **sigue vigente**; no se cancela ni se reprograma con un carro en ruta; el nivel «Solo ver» no informa ni decide; se pregunta «¿Salir sin guardar?»; las reuniones del Excel también mandan aviso al teléfono; el gráfico del Resumen se entiende («3 tareas» por persona).
- Tocar una notificación con la app ya abierta **abre ese módulo**; cada aviso lleva su propia etiqueta (no se pisan); si cambia la llave VAPID, el teléfono se vuelve a suscribir solo.
- Buzón (`Codigo.gs`): ya no daña fechas con hora, no corta los correos reenviados, reintenta si el token vence y no bloquea un hilo por un fallo.

## Aviso de privacidad y autorización (Ley 1581)

Con el aviso activo, las cuentas propias leen el texto al entrar y marcan la casilla para autorizar el uso de sus datos. La app guarda la versión aceptada y la hora del servidor. Si la persona elige «No acepto, salir», se cierra su sesión. Las personas de prueba siguen entrando como siempre.

El texto se cambia en `privacidad.js`. Cada vez que se publique un texto nuevo, se suben juntos `version` en ese archivo y `avisoVersionMin()` en `firestore.rules` para que las cuentas propias vuelvan a aceptar. El aviso está apagado en la demo. Antes de activarlo en la app real, Jurídica debe revisar el borrador y completar el responsable y el correo. [Ley 1581 de 2012](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)

## Lista antes de pasar a uso real con datos de la empresa
Esto **no se hizo a propósito** en la etapa de pruebas (para no complicar el ingreso). Hay que hacerlo **justo antes** de usar datos reales:
1. **Apagar las cuentas de prueba** en las reglas de Firebase y en los Workers (`avisos/worker.js`, `agente/worker.js`): hoy la clave de las personas de prueba es pública a propósito.
2. **Cerrar `codigosDireccion`** (códigos de Gerente y Jefe) y revisar quién puede crear códigos de rol.
3. **Limitar los permisos de Push** (qué rol puede avisar a cuál) y cerrar la lectura de `avisos` por destinatario.
4. **Separar las fotos** de los documentos (Firebase Storage) en vez de guardarlas dentro de cada documento, y crear una **copia privada** de la app con **otro proyecto de Firebase**.
5. **Pegar las reglas nuevas** (`firestore.rules`): hay dos ajustes de esta etapa para pegar a mano en Firebase: (a) la baja directa de un equipo cuya solicitud fue rechazada, y (b) corregir un acta deja vacía la nota de revisión.
6. **App Check:** el código está listo y apagado (`APPCHECK_SITE_KEY` en `config.js`); falta la consola (pasos en `docs/app-check-pasos.md`, y probar antes que n8n sigue funcionando). **Subir el SDK de Firebase** (hoy 10.12.2): no se subió porque las pruebas usan un Firebase falso; se hace con una prueba contra Firebase real.
7. **Política de contraseñas en Firebase** (la regla de «10 caracteres» hoy solo se revisa en la pantalla): Authentication > Configuración (Settings) > Política de contraseñas (Password policy): mínimo 12 caracteres y modo **Require** (obligatorio). Para las cuentas que ya existen con clave corta, el modo **Notify** (solo avisa). Para probarlo, intentar crear una cuenta con 9 caracteres: debe fallar. **Por confirmar con una prueba real:** el mensaje que devuelve Firebase (la app ya lo traduce si llega como `auth/password-does-not-meet-requirements`).
8. **Variables de los Workers (avisos y agente)**: poner `ORIGENES` con la dirección de la app real (sin ruta, por ejemplo `https://control.ejemplo.com`; varias separadas por coma). Con eso se cierra a GitHub Pages y a «localhost». Sin `ORIGENES` los Workers siguen como en la demo. Solo para probar en un computador se pone además `MODO_PRUEBAS = 1`. **Volver a pegar los dos Workers** en Cloudflare después de esta etapa.
9. **Límite de uso más estable (opcional):** en cada Worker, Settings > Bindings > Add > **Rate Limiting**, con el nombre `LIMITE`, para el límite por minuto. Si no se crea, se usa el conteo en memoria de siempre (aproximado).
10. **Pegar las reglas nuevas de las fotos con cámara** (`firestore.rules`): `fotoInfo` y `servidorEn` son campos nuevos (opcionales) de novedades, tanqueos, salidas y llegadas, compras y reuniones.
11. **Pegar también la regla de la hora en las reservas** (`firestore.rules`): las reservas de carro ahora guardan el día con la hora; las viejas, solo el día, siguen valiendo.
12. **Dominio propio** para la app real: no usar el `*.github.io` de la demo (todas las páginas de la cuenta comparten ese origen y el almacenamiento del navegador).
13. **Gemini:** el plan gratis no sirve para correos ni listas de pedidos con datos de personas o de la empresa (sus términos permiten usar lo enviado). En la app real `IA_PEDIDOS` va en `false` en `config.js` (queda solo el lector sin IA); para usar Gemini con datos reales hay que pasar a plan de pago o no usar el agente. Necesita el «sí» de Jeiler. Para activar la lectura de pedidos en la demo, vuelve a pegar `agente/worker.js` en **Cloudflare → Workers → `agente-demo`** y verifica que el secreto **`GEMINI_API_KEY`** esté guardado en **Settings → Variables and Secrets (Configuración → Variables y secretos)** (nunca en el código).
14. **Ley 1581 de 2012 (datos personales):** la pantalla de aviso y autorización ya existe. Falta que Jurídica revise y complete el borrador para activarlo con el texto aprobado.
15. **Pegar las reglas nuevas** (`firestore.rules`): esta etapa agrega `plantillasRol` y `auditoriaPermisos` y el campo `plantillaId` en `usuarios`. Sin pegarlas, el panel de plantillas muestra el error de permisos.
16. **Ingreso con Google:** interruptor `ENTRAR_CON_GOOGLE` en `config.js` (demo prendido; real apagado). En la real, además, apagar Google en Firebase > Authentication > Método de acceso, solo después de confirmar que nadie entró únicamente con Google.
17. **n8n de la app real:** los 5 flujos «Control REAL · …» ya están generados (`automatizaciones/n8n/control-real-*.json`); falta montarlos con el paso a paso de `automatizaciones/LEEME-REAL.md` (robot, Google Cloud aparte, credenciales «Control REAL · …», hoja propia, probar con `destinoPrueba`).
18. **Fotos a Storage:** Firebase Storage ahora pide el plan **Blaze** (de pago, con tarjeta). No activarlo sin el «sí» de Jeiler. Mientras tanto, las fotos viven dentro de los documentos.
19. **Revisión de seguridad de Astra:** ver la tabla de 12 hallazgos en `SEGURIDAD.md`. Quedan parciales o pendientes los que necesitan un servidor de confianza (#1 completo, #6, #8) y el #11 (fotos aparte).

## 18. Quién hace qué (la matriz de roles)

Regla de oro: **cada rol tiene solo lo mínimo para su trabajo; quien aprueba no ejecuta; solo la Jefe puede todo; lo demás lo da o quita la Jefe** desde «Personas y permisos». La pantalla **oculta** lo que la persona no puede usar y las **reglas de Firebase lo bloquean** de verdad (aunque alguien llame a la base directo). La tabla de pruebas está en `pruebas/matriz.mjs`.

| Módulo | Jefe | Gerente | Coord. compras | Coord. proyecto | Compras | Bodega | Transporte | Conductor | Encargado eq. | Soporte | Logística, Profesional, Administrativo | Colaborador | Financiero | Consulta |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Equipos | Todo | Ver | no | no | no | no | no | no | Hace | Hace | no | no | no | no |
| Inventario | Todo | Ver + pide material y compras | Autoriza compras | Pide y confirma cotizaciones de sus proyectos | Compra | Bodega | Pide material | Pide material | Pide material | Pide material | Pide material | Pide material | Ve todo | Ver |
| Vehículos | Todo | Ver | no | no | no | **no** | **Aprueba y asigna (no registra salidas)** | **Su carro: salida, llegada, novedades, tanqueos** | no | no | no | no | no | **Ver con Resumen y Reportes** |
| Reuniones | Todo | Ver | no | Asiste | Informa comida | Informa comida y logística | Informa carros | Su viaje | no | no | Su tarea | **no** | **no** | no |

**Quién registra la salida y la llegada de un carro:** el **Conductor** de ese carro (desde su teléfono, con las 5 fotos y la revisión), la **Jefe**, o quien la Jefe marque con la función **«Registra salidas y llegadas de cualquier carro»**. Transporte aprueba el pedido, asigna el conductor y entrega las llaves, pero no la registra.

**Funciones sueltas que da la Jefe (aparte del rol):** **Da informe en la reunión del miércoles** (para cualquier rol) · Puede pedir compras · Ve las cantidades de la bodega · Ve todos los carros · **Registra salidas y llegadas de cualquier carro** · **Puede pedir un carro**. En la ficha de cada persona salen la función de informe semanal y **las funciones de los módulos que tiene**, agrupadas por módulo; arriba hay **un resumen en una línea** («Bodega · Inventario: encargada de bodega · Vehículos: sin acceso · …») y, si un cambio junta aprobar con hacer (por ejemplo darle a Bodega «Vehículos: Transporte»), la app **avisa antes** y deja el cambio en el historial. Las personas de prueba (clave pública) no tienen perfil: para mostrar el cambio en vivo hay que usar una cuenta propia de Jefe y una cuenta propia de prueba.

**Gastos de los carros (Resumen y Reportes):** todo sale de una sola cuenta: del 1 al último día del mes (en Reportes, del periodo elegido), sin lo de otros meses. **Las novedades sin carro se muestran aparte** y no entran en el total. **«Por conductor»** reparte el combustible y las novedades por el conductor que llevaba cada registro (un carro que cambió de conductor reparte bien; lo viejo sin conductor anotado va en «Sin conductor anotado»). **Los mantenimientos no son del conductor:** salen aparte, por carro, y los conductores más los mantenimientos suman el total.

**Publicar reglas y app JUNTAS.** Reglas nuevas con la app vieja: Bodega ve «sin permiso», Transporte ve un botón de salida que falla y quien solo pide no carga sus pedidos. App nueva con reglas viejas: fallan los pedidos filtrados y «recibir» no deja la marca de quién compró.

---

## 19. Datos de ejemplo con historia

La versión **32** incorpora a los dos coordinadores de ejemplo y la copia de existencias sin precios. Al entrar con la Jefe de prueba se actualizan los datos de la demo. Se conservan los proyectos que ya existen.

Para presentar, la demo trae casi 6 meses de historia **inventada** (fechas relativas a hoy, repartidas en meses distintos) y **3 sedes** (Bogotá, Riohacha y Guamal). Todo deja su rastro como lo deja la app cuando una persona lo hace, y lo registra el rol que de verdad puede hacerlo.

| Qué | Datos anteriores (versión 27) | Quién lo registra |
|---|---|---|
| Carros | **7** (2 en Bogotá, 3 en Riohacha, 2 en Guamal; 1 en taller en Riohacha) | La Jefe; todos con `sede` y su conductor de la misma sede |
| Tanqueos | **57**, con 3 de consumo raro | El Conductor de ese carro; cada cuarto, Transporte |
| Salidas y llegadas | **20 viajes** (**40 registros**) | El Conductor de ese carro (uno lo registró la Jefe). Transporte solo entrega las llaves |
| Novedades | **20**: unas revisadas con costo, 4 sin revisar (3 con datos de foto) | Las reporta el Conductor (o Transporte); las revisa Transporte o la Jefe, nunca quien reportó |
| Reservas | **5**: 1 aprobada hoy, 1 rechazada y 3 pedidas (Bogotá, Riohacha y Guamal) | Piden conductores; aprueban Transporte de esa sede, Wilson o la Jefe |
| Equipos | **23** repartidos en las 3 sedes (13 Bogotá, 5 Riohacha, 5 Guamal), **17 actas** y **8 tareas** | Encargado de cada sede (Fabián, Kevin, Mónica); Soporte revisa actas; la Jefe aprueba bajas y traslados |
| Pedidos de material | **34** (incluidos pedidos de Daniela en Riohacha y Jhon en Guamal; 6 pendientes) | Piden las personas de la empresa; entrega Bodega o la Jefe |
| Compras | **22**: pedida, autorizada, comprada, recibida y rechazada | Pide quien puede pedir compras; autoriza la Coordinadora; compra Fredy; recibe Bodega o la Jefe |
| Movimientos de bodega | **56**: entradas por compra, salidas por entrega, daños y conteos | Bodega o la Jefe |
| Reuniones | **11** (6 hechas con su acta, 2 próximas, 1 cancelada…), **74 tareas** | Como en Reuniones: Jefe autoriza, Conductor confirma, Profesional confirma, Administrativo hace el acta |

**Lo que se cuida:** los kilómetros de cada carro solo suben; cada registro de Vehículos y Equipos lleva su `sede`; cada conductor tiene un solo carro de su misma sede; las existencias de cada artículo son la suma de sus movimientos; los ids no se repiten (las actas nuevas llevan prefijo de sede para que dos sedes no choquen).

**Para presentar:** en Reportes de Vehículos escoge **«Últimos 3 meses»** o **«Todo»** (el «Este mes» solo tiene los días que van del mes). Con tantos registros se ven las listas largas: el historial del ABC 123 trae más de 40 pasos de 30 en 30 («Ver más») y Movimientos muestra 50 y «Ver más».

**Se recarga solo:** los datos suben a la **versión 27**; la primera vez que entre la Jefe de prueba se borran y se vuelven a cargar (se pierde lo que se haya cambiado en la demo). Avisa antes de la presentación.

**Cambios que se notan:** la clase ABC sale **7 A, 5 B y 8 C** y «Te toca contar hoy» trae **8 artículos** (6 en Riohacha, 1 en Guamal y 1 en Bogotá).

---

## 20. Sedes: quién ve qué

La empresa trabaja en **3 sedes**: **Bogotá**, **Riohacha** y **Guamal**. En **Vehículos** y **Equipos**, cada persona ve solo lo de su sede, salvo quien tiene permiso para ver las 3. Esto lo aplica **la pantalla y también las reglas de Firebase** (`firestore.rules`).

### Vehículos (carros, novedades, tanqueos, salidas y llegadas, reservas)
| Nivel en Vehículos | Qué ve |
|---|---|
| **Conductor** (`reporta`) | Solo **su carro** asignado (igual que antes) |
| **Transporte** (`autoriza`) **sin** el extra `todasSedes` | Solo los carros, registros y reservas de **su sede** (y asigna solo conductores y carros de esa sede) |
| **Transporte** (`autoriza`) **con** el extra `todasSedes` (ej. Wilson Muñoz) | **Las 3 sedes**, con filtro por sede y resumen «Cómo está cada sede» |
| **Jefe**, **Gerente** y **Consulta** | **Las 3 sedes**, con filtro y resumen por sede |

### Equipos (equipos, actas y agenda)
| Nivel en Equipos | Qué ve |
|---|---|
| **Encargado de equipos** (`encargado`) **sin** `todasSedes` | Solo los equipos, actas y tareas de **su sede** |
| **Encargado de equipos** (`encargado`) **con** `todasSedes` | **Las 3 sedes** |
| **Soporte** (Ángel Ortiz), **Jefe** y **Gerente** | **Las 3 sedes**, con filtro y resumen por sede |

Solo la **Jefe** puede cambiar un equipo de sede (botón **«Cambiar de sede»** en la hoja de vida, que deja línea en el historial) y cambiar la **Sede** o el extra **«Ve las 3 sedes»** (`todasSedes`) de una cuenta propia en «Personas y permisos».

### Inventario y Reuniones
- **Inventario (Bodega):** **todos siguen viendo las 3 bodegas** (las reglas no cambian). Si la persona es de Bodega, la app abre filtrada en **su sede** (por ejemplo, Daniela abre en Riohacha) y puede tocar «Todas las bodegas» cuando quiera.
- **Reuniones:** no cambia en esta fase.
- **Avisos (campana y teléfono):** también respetan la sede. Un conductor, Transporte, un Encargado de equipos o Bodega de una sede solo reciben avisos de esa sede (y en Bodega, también los avisos generales o compras de varias bodegas); Gerentes, la Jefe, Compras, la Coordinadora, Financiero, Soporte y quien tenga `todasSedes` reciben todos. En Inicio («Lo pendiente»), a Bodega solo le cuentan los pendientes de su sede.

### Personas para probar en la reunión
En la pantalla de entrada hay un desplegable **«Agrupar por: Unidad / Sede»** (por sede salen 3 grupos: Bogotá, Riohacha y Guamal) y cada tarjeta dice abajo **qué ve** esa persona. Las 11 personas nuevas terminan en *(ejemplo)* y están en la unidad *Sedes regionales (personas de ejemplo)*:

| Persona | Rol | Sede | Qué debe ver al entrar |
|---|---|---|---|
| **Carolina Castillo** | Jefe | Bogotá | Todo en las 3 sedes: los **7 carros** y **21 equipos activos** con filtro y «Cómo está cada sede» |
| **Wilson Muñoz** | Transporte *(todasSedes)* | Bogotá | Los **7 carros** de las 3 sedes, con filtro y resumen por sede |
| **Oscar Farfán** | Conductor | Bogotá | Solo su carro **ABC 123** |
| **Camilo Rojas** *(ejemplo)* | Conductor | Bogotá | Solo su carro **MNO 345** |
| **Hernán Brito** *(ejemplo)* | Conductor | Riohacha | Solo su carro **DEF 456** |
| **Rafael Ospino** *(ejemplo)* | Conductor | Riohacha | Solo su carro **JKL 012** |
| **Yesid Pabón** *(ejemplo)* | Conductor | Guamal | Solo su carro **GHI 789** |
| **Luis Mendoza** *(ejemplo)* | Conductor | Guamal | Solo su carro **STU 901** |
| **Ana Fuentes** *(ejemplo)* | Transporte | Riohacha | «Solo tu sede: Riohacha»: solo **DEF 456, JKL 012, PQR 678** y la reserva de Riohacha; nada de Bogotá ni Guamal |
| **Edwin Castaño** *(ejemplo)* | Transporte | Guamal | «Solo tu sede: Guamal»: solo **GHI 789 y STU 901** y la reserva de Guamal; nada de Bogotá ni Riohacha |
| **Fabián Barbosa** | Encargado de equipos | Bogotá | «Solo tu sede: Bogotá»: solo los **12 equipos activos** (DEMO-0001 a 0012), actas y tareas de Bogotá |
| **Kevin Solano** *(ejemplo)* | Encargado de equipos | Riohacha | «Solo tu sede: Riohacha»: solo los **5 equipos** (DEMO-0014 a 0018), actas y tarea de Riohacha |
| **Mónica Rangel** *(ejemplo)* | Encargado de equipos | Guamal | «Solo tu sede: Guamal»: solo los **4 equipos activos** (DEMO-0019, 0020, 0022, 0023), actas y tarea de Guamal |
| **Ángel Ortiz** | Soporte | Bogotá | **Los 21 equipos** y todas las actas de las 3 sedes, con filtro y resumen por sede |
| **Daniela Gómez** *(ejemplo)* | Bodega | Riohacha | Abre filtrada en **Riohacha** y puede ver **las 3 bodegas** (20 artículos en «Todas») |
| **Jhon Ruiz** *(ejemplo)* | Bodega | Guamal | Abre filtrada en **Guamal** y puede ver **las 3 bodegas** |

**Importante al publicar:** reglas (`firestore.rules`) y app se publican **JUNTAS** (pegar las reglas en Firebase justo antes de pasar `desarrollo` a `main`).

---

## 21. Informes para la reunión del miércoles

Todos los miércoles la empresa hace una reunión de seguimiento. Para no armar los reportes a mano, cada área trae un botón **«Informe»** junto a **«Descargar base de datos»** (y en **Inicio** hay un **Informe general** para dirección). Los informes solo leen datos que ya están en la app: nunca modifican nada ni escriben en Firebase.

### 21.1 Quién ve cada informe

| Informe | Dónde está | Quién lo ve |
|---|---|---|
| **Vehículos** | Vehículos › Carros y Reportes | Transporte (`autoriza`), Jefe y Gerentes |
| **Inventario** | Inventario › Bodega, Resumen y Panorama | Bodega, Coordinadora de compras, Compras, Financiero, Jefe y Gerentes |
| **Equipos** | Equipos › Equipos y Resumen | Encargado de equipos, Soporte, Jefe y Gerentes |
| **Reuniones** | Reuniones › Próximas y Resumen | Jefe, Gerentes y Administrativa con el permiso extra «Encargada de reuniones» |
| **Informe general (las 4 áreas)** | Inicio (tarjeta «Informe para la reunión del miércoles») | Solo Jefe y Gerentes |

Conductor, Colaborador, Consulta y quien solo pide material **no** ven el botón «Informe».

### 21.2 Períodos (semana de miércoles a martes) y cifras «del período» vs «hoy»

Al tocar **«Informe»** se abre la ventana para escoger el período (calculado siempre en **hora de Colombia**, `America/Bogota`):

- **Semana de la reunión** *(por defecto)*:
  - Si hoy es **miércoles**, toma la semana cerrada del **miércoles anterior al martes de ayer**.
  - Si es cualquier otro día (jueves a martes), toma desde el **último miércoles hasta hoy**, con la marca *(semana en curso, hasta hoy)*.
- **Semana anterior**: la semana completa de miércoles a martes inmediatamente anterior.
- **Este mes** y **Mes anterior**.
- **Últimos 3 meses**.
- **Escoger fechas**: permite elegir manualmente *Desde* y *Hasta*.

Cada cifra clave indica claramente a qué corresponde:
- **Cifras del período** (salidas, km, costo de carros, entradas, salidas de bodega, compras, actas, reuniones realizadas): miden lo ocurrido entre la fecha inicial y la final. Se comparan contra el período anterior de la misma duración con flecha `▲` o `▼` (si el período anterior fue 0, dice «no hubo datos en el período anterior» y nunca divide por cero) y semáforo (**Bien** verde, **Ojo** naranja, **Atención** rojo).
- **Cifras «a hoy»** (documentos por vencer, artículos agotados, valor en bodega, equipos activos, tareas vencidas, garantías, bajas por aprobar, próximas reuniones y actas faltantes): llevan **(hoy)** en el título y muestran **«Foto de hoy (no se compara)»** sin flecha `▲`/`▼`, porque reflejan el estado actual y no existe foto histórica del período anterior.
- **Qué significa cada cifra:** debajo de cada tarjeta (en pantalla y PDF) y en la columna **«Qué significa»** del Excel sale una explicación corta en español simple. La lista completa de fórmulas y filtros está en `docs/indicadores.md`.

### 21.3 Sede, áreas y qué partes descargar

En la ventana del informe puedes armar el reporte a tu medida antes de tocar **Ver informe**, **Descargar PDF** o **Descargar Excel**:

- **Sede o bodega:** quien ve las 3 sedes puede filtrar por **Todas · Bogotá · Riohacha · Guamal** (en Inventario, **Todas las bodegas** o una bodega; Bodega abre en su sede pero puede ver todas). Quien solo maneja una sede saca el informe solo de su sede. Reuniones es general (sin sede).
- **Áreas (solo en el Informe general de Inicio):** marca o desmarca **Vehículos, Inventario, Equipos, Reuniones y Coordinadores** (todas vienen marcadas). El índice, el resumen general, los temas, el PDF y el Excel incluyen solo las áreas marcadas; si no son todas, el nombre del archivo dice cuáles lleva (por ejemplo `Informe reunion 2026-12-09 Vehiculos e Inventario.xlsx`). No deja quitar la última área.
- **Qué incluir (solo en Inventario):** marca o desmarca **Bodega (existencias y movimientos)**, **Compras** y **Pedidos de material**. Si dejas solo «Compras», no salen tarjetas, gráficas ni hojas de bodega.
- **Partes (en todos los informes):** marca o desmarca **Resumen y cifras**, **Gráficas**, **Alertas y recomendaciones** y **Detalle (anexo y tablas)**. Quitar «Gráficas» las omite en pantalla y PDF; quitar «Detalle» quita el anexo en PDF y las hojas de detalle en Excel.
- La app recuerda tu última selección por tipo de informe mientras dure la sesión (`sessionStorage`) y siempre exige dejar al menos una opción marcada en cada grupo.

### 21.4 Qué trae cada informe

Cuando todas las partes están marcadas, cada informe de área trae:

1. **Encabezado:** logo de la empresa, título con frecuencia y sede, rango de fechas, «Preparado por» (nombre y cargo), fecha/hora en que se sacó y la etiqueta «Datos de ejemplo».
2. **Lo más importante de la semana (o del período):** de 3 a 5 frases en español sencillo con números concretos: qué se movió, qué no se movió, qué falta y por qué importa.
3. **Cifras clave:** tarjetas con el valor, la comparación (`▲`/`▼` solo en cifras del período; «Foto de hoy» en las de hoy), el semáforo de color, el desglose y la línea **«qué significa»**.
4. **Gráficas del período:** barras horizontales limpias (sin librerías externas) con una **frase de lectura** debajo que resume el hallazgo principal. Debajo de cada gráfica, **«Ver detalle»**: en la lista desplegable **«Ver»** se escoge una barra (por ejemplo «Jueves (3)» o «Disponible (6)») y aparecen los registros que la forman (qué salidas, con placa, conductor, hora y km; qué carros; qué artículos o compras; qué equipos), máximo 10 con «Ver todos (n)», la línea de total y **«Ver en Consultar»** para seguir filtrando. En Vehículos, Inventario y Equipos. Al imprimir no sale; si se marca la parte «Detalle», el PDF trae al final un anexo compacto con los registros de cada barra.
5. **Lo que se hizo:** lista corta de los movimientos y avances del período.
6. **Pendiente y alertas:** lo vencido, lo agotado y lo sin resolver (marcado en rojo o naranja).
7. **Recomendaciones:** de 3 a 6 acciones sugeridas por reglas automáticas, cada una indicando **Quién** (cargo sugerido) y **Por qué**.
8. **Para la reunión:** temas para decidir y un cuadro **«Acuerdos de la reunión»** con 5 renglones en blanco para llenar a mano al imprimir o en PDF.
9. **Anexo:** tabla de detalle del período (hasta 40 filas en pantalla/PDF; el Excel trae el detalle completo).
10. **Glosario corto y pie:** explica solo los términos que aparecen en ese informe (como *uso de flota*, *Recibidos*, *sin autorizar* o *bajo del mínimo*), seguido del pie «Generado con Control · datos de ejemplo».

**Listas desplegables con buscador:** todos los filtros y selectores de opciones de la app (Período, Sede, Bodega, Estado, Categoría, «Ver por», Tipo, Orden, Áreas del informe…) usan la misma **lista desplegable con buscador**: toca la lista y escoge; también puedes escribir para buscar (sin importar tildes ni mayúsculas). Cuando se escogen **varias** opciones y son 4 o menos (como «Qué incluir» o «Partes» del informe), salen como casillas a la vista; si son 5 o más (como «Áreas»), salen dentro de una lista desplegable con casillas. Solo las pestañas de cada módulo siguen como navegación.

### 21.5 Cómo guardar el PDF en el teléfono (o computador)

El botón **«Descargar PDF»** abre el cuadro de impresión del navegador ya formateado para hoja **A4** (sin barra superior, sin pestañas y con colores):

- **En el teléfono (Android o iPhone):** toca **Descargar PDF** y luego usa **Compartir** o **Imprimir → Guardar como PDF** *(Save as PDF)*.
- **En computador:** en el cuadro de impresión elige **Guardar como PDF** *(Save as PDF)* y activa «Gráficos de fondo» si tu navegador los desactiva por defecto.

### 21.6 Qué trae el Excel del informe

El botón **«Descargar Excel»** baja un archivo `.xlsx` con el formato estándar de la app, adaptado a las partes que marcaste:

- **Resumen** *(si marcaste Resumen y cifras)*: todas las cifras clave con valor, período anterior (o «Foto de hoy»), cambio, **Semáforo** coloreado, **Qué significa** y detalle.
- **Alertas y recomendaciones** *(si marcaste Alertas y recomendaciones)*: alertas urgentes, alertas, recomendaciones (con **Quién** y **Por qué / nota**) y temas para la reunión.
- **Hojas de detalle** *(si marcaste Detalle)*: una hoja por cada tipo de registro del área o de las secciones incluidas (por ejemplo en Vehículos: carros, salidas, tanqueos, novedades, reservas y por conductor; en Inventario: artículos, movimientos, pedidos de material, compras y más pedidos; en Equipos: equipos, actas, tareas y equipos por sede; en Reuniones: reuniones, necesidades por tipo, próxima semana y detalle de necesidades), con **todas las filas** sin recorte.

### 21.7 Informe general en Inicio

La **Jefe** y los **Gerentes** ven en la pestaña **Inicio** una tarjeta **«Informe para la reunión del miércoles»** que junta las **5 áreas** (Vehículos, Inventario, Equipos, Reuniones y **Coordinadores**, o las que escojas) en un solo documento, y debajo la tarjeta **«Informes de coordinadores: X de Y enviados»** para abrir y leer cada informe semanal directamente:

- **Portada con índice** y resumen general adaptados a las áreas elegidas.
- **Una página por cada área marcada** (al imprimir, cada área empieza en página nueva) con «Lo más importante de la semana», cifras clave explicadas, gráficas, sus 3 alertas principales y sus recomendaciones.
- En el área **Coordinadores** salen todos los informes **enviados** de esa semana y la lista **«Falta por enviar»** (los borradores nunca se muestran: solo dicen «Tiene borrador»).
- **Cierre «Temas y acuerdos de la reunión»** (que reúne las alertas y los temas propuestos por los coordinadores) y **Glosario** solo con lo que aparece en las áreas elegidas.
- En **Excel**, trae «Resumen general», «Alertas y recomendaciones», las hojas de detalle de las áreas marcadas, y las hojas **«Coordinadores»** (una fila por informe enviado) y **«Temas para decidir»**.

### 21.8 Mejoras en «Descargar base de datos»

El botón **«Descargar base de datos»** (disponible en Vehículos, Equipos, Reuniones, Compras y Bodega) ahora es más fácil de llenar y también lo ven quienes tienen permiso de **Informe** (por ejemplo Gerentes, Transporte o Soporte):

- **Quién baja y quién sube:** quien tiene permiso de informe en un módulo pero no puede editar esa base ve **solo «Descargar base de datos»** (sin «Subir Excel»). «Subir Excel» sigue igual: solo para quien puede cambiar datos, siempre con vista previa y sin guardar nada hasta tocar «Guardar».
- **Hoja «Instrucciones»:** es la primera pestaña del archivo. Explica los **3 pasos** (llenar o cambiar → guardar → subir en la app) con colores y una leyenda clara: **gris** = solo mirar, **amarillo claro** = falta un dato obligatorio, **rojo** = fecha vencida, **fila de ejemplo** = se ignora.
- **Ayuda al tocar cada celda:** cada columna editable muestra un mensaje en español al seleccionarla (por ejemplo «Escoge de la lista», «Solo números enteros, sin puntos ni signos», «Fecha: día/mes/año» u «Obligatorio en una fila nueva») y valida errores en español.
- **Fechas reales (`dd/mm/yyyy`):** las columnas de fecha llevan validación de fecha (no dejan escribir texto) y formato `dd/mm/yyyy`; al subir el archivo la app las lee sin problemas.
- **Columna «¿Lista?» y colores:** va al final, en gris y con fórmula automática. Dice **«Lista»** o **«Falta: Placa, Sede»** en las filas nuevas sin ID, pinta la fila de **amarillo claro** si falta algún dato obligatorio y marca en **rojo** las fechas vencidas (SOAT, técnico-mecánica o garantía, según el módulo). Al subir el Excel, la app ignora esta columna igual que las demás columnas grises.
- **Hoja «Resumen» con fórmulas:** usa `COUNTIF`/`COUNTIFS` para contar totales por estado, sede, bodega, categoría o comunidad sin contar la fila de ejemplo; se actualiza sola mientras llenas la tabla.
- **Sin contraseña:** la hoja no se bloquea con contraseña, para que puedas filtrar, copiar y trabajar cómodo en Excel.

### 21.9 Informe semanal de los coordinadores

Todos los coordinadores (tengan o no un módulo propio en la app), TI y la Jefe pueden llenar y enviar su **informe semanal** para la reunión del miércoles:

- **Quién lo llena:** quien tenga la función **«Da informe en la reunión del miércoles»** (`informeSemanal`). En la demo viene activada para **Mauricio Giraldo** (Coord. Compras), **Wilson Muñoz** (Coord. Transporte), **Margaret Pulido** (Coordinador SGI), **Luisa Quintero** (Coord. Licitaciones), **Osler Monroy** (Coord. Gestión Humana), **Ángel Ortiz** (Asistente TI), **Fabián Barbosa** (Auxiliar TI), **Andrés Beltrán** (Bodega) y **Carolina Castillo** (Jefe). En cuentas propias, la Jefe la activa o quita desde **Personas y permisos** a cualquier rol.
- **Cómo se llena y envía (dos formas opcionales):** en **Inicio** aparece la tarjeta **«Mi informe para la reunión del miércoles»** con su estado (**Sin empezar**, **Borrador guardado** o **Enviado el martes 8, 4:10 p. m.**). Al abrirla se escoge la semana (por defecto la de la reunión, de miércoles a martes) y arriba de los cuadros el coordinador elige entre dos opciones en **«¿Cómo quieres llenarlo?»**:
  1. **«Lo escribo yo»:** llena a mano los 5 cuadros (*Qué se hizo* —obligatorio al enviar—, *Qué quedó pendiente*, *Problemas o bloqueos*, *Recomendaciones* y *Temas para decidir*) y hasta 10 **«Cifras que quiero mostrar»** opcionales.
  2. **«Llenar con datos de la app»:** la app rellena los 5 cuadros y las cifras clave con los movimientos de su área en esa semana (con detalle por persona, placas/seriales/artículos, comparación contra la semana anterior y alertas de lo que se sale de lo normal o no cuadra en **Cuadre**). Si ya había texto escrito, pregunta antes si quieres **Reemplazar lo que escribiste**, **Agregar al final** o **Cancelar**. Después queda todo editable para que corrijas lo que quieras antes de guardar o enviar (nunca se envía solo) y aparece **«Volver a llenar»**. Si no te gusta cómo quedó un cuadro, toca **«Borrar»** junto a su título (sale cuando el cuadro tiene texto): queda vacío y el cursor listo para escribir a tu gusto. **«Borrar todo lo escrito»** (pregunta antes) vacía los 5 cuadros y las cifras; lo que ya estaba guardado no cambia hasta que guardes. Quienes coordinan áreas sin datos en la app (SGI, Licitaciones, Gestión Humana) no ven el botón y ven el aviso *«Tu área no tiene datos en la app: escribe tu informe.»*.
  Lo que se escribe o se llena se respalda solo en la sesión (`sessionStorage`) por si se cierra la app. Se puede **Guardar borrador** (y borrarlo mientras sea borrador) o **Enviar informe** (después de enviar se puede editar y queda la hora de la última edición). También trae **Descargar PDF**, **Descargar Excel** y el **historial** de semanas anteriores.
- **Cifras automáticas al lado:** si la persona coordina un módulo de la app (Compras → Inventario/compras, Transporte → Vehículos, TI → Equipos, Bodega → Inventario, Jefe → las 4 áreas), arriba del formulario ve **«Tus cifras de la semana»** en solo lectura y el botón **«Ver mi informe completo»**. El informe de **Equipos (TI)** ahora muestra además los equipos **sin mantenimiento hace más de 6 meses**, los equipos con datos **sin backup reciente (> 90 días)**, los equipos en **Recibidos** y las **garantías que vencen en 90 días**.
- **Dónde lo ven el Gerente y la Jefe:** cada autor ve y edita solo lo suyo (lo hacen cumplir las reglas de Firebase). La Jefe y los Gerentes ven todos los informes **enviados** desde la tarjeta **«Informes de coordinadores: X de Y enviados»** en Inicio y dentro del **Informe general** (área **«Coordinadores»**, hoja Excel **«Coordinadores»** y hoja **«Temas para decidir»**), junto con la lista **«Falta por enviar»** (los borradores nunca se muestran; solo dicen «Tiene borrador»).

---

## 22. Consultar: filtros, fechas y totales

En **Inventario**, **Vehículos** y **Equipos** existe la pestaña **«Consultar»** para llegar rápido a cualquier dato o problema sin sumar a mano. Respeta exactamente los permisos actuales (nadie ve algo que hoy no puede ver: por ejemplo, quien solo pide material no ve Consultar, Bodega abre en su bodega y Transporte o Encargado de una sola sede ve solo su sede).

### 22.1 Cómo funciona el panel de filtros y las fechas
- **En computador (pantalla ancha):** el panel de filtros queda fijo a la izquierda y los totales, la historia y la lista salen a la derecha.
- **En teléfono:** toca el botón **«Filtros»** arriba a la derecha (muestra cuántos filtros hay activos, por ejemplo «Filtros 3») para abrir o cerrar el panel.
- **Cuadros donde se escribe o se escoge:** los filtros con muchas opciones (Sede, Bodega, Proyecto, Categoría, Persona, Proveedor, Conductor, Carro, Artículo, Equipo) son un cuadro donde **escribes para buscar** (salen solo las opciones que coinciden; **Enter** escoge la primera) y una **flecha ▾** que muestra **todas** las opciones. La lista completa solo sale al tocar la flecha y se cierra al escoger o al tocar fuera. Borrar lo escrito en un filtro de lista vuelve a «Todos». En Vehículos, la flecha de **Carro** muestra todos los carros con placa, modelo, sede, estado (Disponible, En uso, En taller) y conductor.
- **Los filtros se aplican al instante** (sin botón «Aplicar») y la app recuerda tu último filtro de cada módulo mientras dure la sesión. Con **«Limpiar filtros»** vuelves al inicio.
- **Fechas específicas (en hora de Colombia):** puedes elegir **Hoy**, **Ayer**, **Esta semana** (lunes a domingo), **Semana de la reunión** (miércoles a martes), **Este mes**, **Mes anterior**, **Últimos 3 meses**, **Todo**, **Un día** (una fecha exacta) o **Desde / Hasta** (cualquier rango). Siempre se muestra el rango en palabras (por ejemplo, *«Del martes 1 al miércoles 9 de diciembre de 2026»*).
- **Desde los Resúmenes:** el selector de período ahora también trae **Un día** y **Escoger fechas**, más el botón **«Filtrar»** que abre Consultar con el mismo período y bodega o sede. Dentro del Detalle de cualquier tarjeta o barra también está **«Ver en Consultar»**.

### 22.2 Qué calcula cada total (las mismas cifras del Resumen y del Informe)
Cada tarjeta de total se puede tocar para ver el detalle de esos registros, y el botón **«Descargar Excel»** baja exactamente las filas filtradas más una **fila final de totales**:
- **Inventario:**
  - Con movimientos (**Todo · Entradas · Salidas · Traslados**): **Entró** (unidades y pesos), **Salió** (unidades y pesos), **Trasladado** (unidades y pesos), **Todo** (la suma exacta de los tres) y **Neto** (entró − salió). Sin filtro de bodega, los traslados entre bodegas no cambian el neto de la empresa; cuando filtras **una sola bodega**, los traslados que llegan a esa bodega suman (+) y los que salen restan (−), y la tarjeta lo explica en su nota.
  - Con **Tipo › Compras**: **Total comprado** (ejecutado: compradas, recibidas y sin autorizar), **Recibidas**, **En curso** y **Sin autorizar**.
- **Vehículos:** **Salidas** (cantidad y km recorridos), **Tanqueos** (cantidad, galones y pesos), **Novedades** (cantidad y pesos, con filtro de estado Abierta/Revisada), **Mantenimientos** (cantidad y pesos) y **Costo total** (combustible + novedades + mantenimientos, igual que en el Resumen).
- **Equipos:** **Entregas**, **Devoluciones**, **Mantenimientos**, **Backups**, **Tareas** (hechas, pendientes y atrasadas) y **Bajas**, con el valor de compra de los equipos involucrados cuando aplica.

### 22.3 Historia en línea de tiempo de un elemento
Cuando filtras **un solo artículo, carro o equipo** (escribiendo su nombre, código, placa o serial, o tocando la sugerencia que aparece debajo del buscador), arriba de la lista aparece su **Historia** en orden cronológico:
- **Artículo (Inventario):** entradas, salidas, traslados y ajustes (kárdex) con el saldo después de cada paso y el saldo actual en bodega.
- **Carro (Vehículos):** salidas, llegadas, tanqueos, novedades, mantenimientos y cambios de conductor con el kilometraje de cada evento.
- **Equipo (Equipos):** compra, entregas y devoluciones (a quién), mantenimientos, backups y bajas.
- Trae el botón **«Ver toda la historia»** para mirar todos los eventos sin límite de fechas (o volver al rango escogido).

### 22.4 Cuadre: la app revisa sus cuentas
Arriba de los totales en **Consultar** (en Inventario, Vehículos y Equipos) aparece la tarjeta **«Cuadre»**, que revisa sola que los datos y los cálculos sean coherentes y muestra **«Todo cuadra»** (con cuántos registros revisó, la hora y el tiempo que tardó) o la lista de **lo que no cuadra**. La **Jefe** y los **Gerentes** también ven una línea corta de **«Cuadre»** en el Panorama/Resumen que lleva directo a Consultar. **El cuadre solo avisa: nunca cambia ni borra datos por su cuenta.**

- **Qué revisa en Inventario:**
  1. Que la cantidad actual de cada artículo sea igual al saldo de su historia (cantidad inicial + entradas − salidas ± traslados ± ajustes).
  2. Que ningún artículo haya quedado con saldo negativo en algún día de su historia.
  3. Que todo traslado entre bodegas tenga su pareja (salida en el origen y entrada en el destino por la misma cantidad).
  4. Que toda compra para bodega marcada «recibida» tenga su movimiento de entrada en bodega.
  5. Que no haya movimientos de artículos que ya no existen, con cantidad 0 o negativa (salvo ajustes negativos de conteo o ajustes de precio), ni sin fecha.
  6. Que ningún movimiento con cantidad quede sin valor ni costo para sumarlo en pesos.
- **Qué revisa en Vehículos:**
  1. Que los kilómetros de salidas y llegadas vayan en orden (sin retroceder frente a la llegada anterior ni frente a su salida).
  2. Que el kilometraje actual del carro no sea menor que el último kilometraje registrado.
  3. Que no haya tanqueos repetidos (mismo carro, día, valor y galones), tanqueos con galones o valor en 0 o negativo, ni tanqueos de carros que no existen.
  4. Que no haya carros marcados «en uso» hace más de 3 días sin llegada registrada.
  5. Que no haya novedades sin carro ni con costo negativo.
- **Qué revisa en Equipos:**
  1. Que todo equipo marcado «asignado» tenga su acta de entrega y su firma.
  2. Que ningún equipo tenga dos entregas abiertas sin devolución a la vez.
  3. Que no haya devoluciones sin una entrega previa.
  4. Que el estado del equipo coincida con su última acta (no figurar «en bodega» con entrega abierta ni «asignado» si ya se devolvió).
  5. Que ningún equipo dado de baja siga con una entrega abierta.
- **Qué hacer si algo no cuadra:** toca la tarjeta **«Cuadre»** para ver los problemas agrupados por tipo y gravedad (**Alta**, **Media** o **Baja**). Toca cualquier caso para abrir su registro o su historia en Consultar, revisa qué pasó y corrígelo en el módulo que corresponda (por ejemplo, un ajuste por conteo físico, registrar la llegada del carro o cerrar el acta). Luego toca **«Revisar otra vez»** para confirmar que ya cuadra. También puedes bajar la lista con **«Descargar Excel»**. Respeta las bodegas y sedes que puede ver cada persona.

---

## 23. Automatizaciones: correos, recordatorios, resumen semanal y Google Sheets

Para que los avisos importantes lleguen al correo y la base quede respaldada en Google Sheets, la app usa **5 flujos en n8n local** (en tu computador, `http://localhost:5678`, archivos `automatizaciones/n8n/control-*.json` generados desde `logica.js`), siempre en **hora de Colombia** (`America/Bogota`). Como **plan B** (apagado por defecto) queda el robot de **Google Apps Script** (`automatizaciones/Codigo.gs`) por si algún día prefieres correrlo en la nube sin prender el PC.

### 23.1 Qué correos llegan, a quién y cuándo

La app pone los avisos en cola de inmediato. El robot revisa la cola cada dos minutos.

| Evento | A quién le llega | Cuándo |
|---|---|---|
| **Compra «Por confirmar del proyecto»** | Al coordinador del proyecto | Cada **2 minutos** apenas Compras guarda la cotización |
| **Compra por cotizar** | Compras y Bodega con permiso de compra | Al quedar lista para cotizar o cuando el proyecto devuelve la cotización |
| **Compra por autorizar** | Coordinadores de compras y Jefes con cuenta propia, salvo quien pidió. Si pidió Coordinación, va a Gerencia general. Si pidió la Jefe, va a Coordinación o, en su ausencia, a Gerencia general | Al quedar lista para decidir o al subir el precio autorizado |
| **Falta el Gerente** | Todos los Gerentes generales | Al pasar una compra que supera el monto |
| **Decisión de Gerencia** | Los demás Gerentes generales | Al decidir uno, con su identidad, decisión y hora de Colombia |
| **Compra autorizada** | Compras y Bodega con permiso de compra | Al quedar autorizada, con artículos, cantidades, total y quién autorizó |
| **Compra devuelta o rechazada** | A quien la pidió | Al devolver el coordinador una cotización o al rechazar una compra |
| **Pedido de material entregado o no entregado** | A quien pidió el material | Al entregar (total o parcial) o al cerrar sin entregar |
| **Recordatorio diario** | Un solo correo por persona (solo a quien tiene pendientes) | Lunes a sábado a las **7:00 a. m.** (compras por confirmar > 1 día, por autorizar > 1 día, autorizadas sin comprar > 3 días, pedidos sin entregar > 2 días, artículos bajos del mínimo para Bodega/Compras) |
| **Resumen semanal** | Jefe y Gerentes (general y todos los proyectos); cada coordinador de proyecto (**solo sus proyectos**) | Martes a las **3:00 p. m.** (corte miércoles–martes, igual que los informes de la app) |
| **Alerta de presupuesto (80 % y 100 %)** | Coordinador del proyecto, Jefe y Gerente general | Diario a las **8:00 a. m.**, una sola vez por umbral (no se repite) |

**Importante sobre aprobar desde el correo:**
- Los correos **nunca traen botón «Aprobar»**. Traen el resumen, la tabla de artículos, el total y un botón **«Revisar en la app»** (pie fijo: *«Aprueba dentro de la app; este correo no aprueba nada.»*).
- Al tocar **«Revisar en la app»** se abre directo la compra (`#/inventario/compras/<id>`) o el pedido (`#/inventario/pedidos/<id>`), incluso después de iniciar sesión. Si la persona no tiene permiso ve **«No tienes permiso para ver esto»**; si el registro fue borrado ve **«Ya no existe»**.

**¿Qué pasa si el computador estuvo apagado?**
- **Correos de la app:** al encender el PC y arrancar n8n, salen todos los correos pendientes en el primer turno de 2 minutos.
- **Recordatorios diarios, Resumen semanal y Alerta de presupuesto:** al arrancar n8n (y en su repaso horario) revisan `estado/automatizaciones`. Si les tocaba correr hoy y no habían corrido, **corren una sola vez** y guardan la marca del día para no repetirse si reinicias el PC.
- **Copia a Google Sheets:** se ejecuta cada hora y crea la copia diaria **«Historial AAAA-MM-DD»** una sola vez al día.

### 23.2 Copia a Google Sheets y tarjeta en Inicio
- **Cada hora** el flujo **«Control · Copia a Google Sheets»** actualiza 11 pestañas en Google Sheets (Proyectos, Artículos, Movimientos, Pedidos por línea, Compras por línea, Equipos, Actas, Carros, Novedades, Tanqueos y Reuniones) con fechas en hora de Colombia y **sin cédulas, firmas, fotos ni tokens**, más una pestaña **Registro** y una copia diaria **«Historial AAAA-MM-DD»** en Drive (conserva los últimos 30 días). En **Pedidos por línea** lee las entregas desde la lista `entregas` en pedidos nuevos y mantiene el formato viejo para pedidos anteriores; en la cola de correos, un correo con filas dañadas se marca con error y no frena el envío de los demás.
- En **Inicio**, la **Jefe** y el **Administrador** ven la tarjeta **«Automatizaciones»** (solo lectura): cuántos correos hay pendientes, enviados hoy y con error, y la última corrida de cada función (si algún flujo falla, deja el motivo ahí). Si aún no se conecta el robot, avisa *«Todavía no se ha conectado el robot de correos (ver la guía)»*.
- El paso a paso completo para activar las APIs de Google Cloud (en modo **producción**, para que no se venza cada 7 días), crear las 4 credenciales en n8n y probar los flujos (más el flujo opcional de Telegram `automatizaciones/n8n/resumen-telegram.json` y el Plan B en Apps Script) está en **`automatizaciones/LEEME.md`**.

### 23.3 Cómo se apaga
Para detener los envíos o copias automáticas en **n8n**, abre `http://localhost:5678` y apaga el interruptor **Active (Activo)** arriba a la derecha en cada flujo que quieras pausar. *(Si estás usando el Plan B de Apps Script en `script.google.com`, corre la función **`desinstalar`**.)*

---

*Fin de la guía. Si algo no queda claro, o quieres que agregue un capítulo (por ejemplo, un paso a paso de cómo probar cada rol uno por uno), dímelo.*
