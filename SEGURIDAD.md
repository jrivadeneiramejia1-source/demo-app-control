# Seguridad de la app (informe)

Revisión hecha el 20 de noviembre de 2026 sobre la rama `desarrollo`. Todo con herramientas gratis. Aquí no hay claves ni datos reales.

## Qué se revisó y con qué
| Qué | Herramienta | Resultado |
|---|---|---|
| Fallas en el código (XSS y similares) | Semgrep (`p/javascript`, `p/security-audit`, `p/xss`) | Antes y después: 1 aviso, en un archivo de pruebas (`pruebas/worker.mjs`, cifrado AES-GCM de la prueba). Nada en la app. |
| Claves olvidadas en archivos | detect-secrets | 13 avisos, todos falsos: la clave web de Firebase (`config.js`, pública por diseño), textos de error y claves de prueba inventadas. |
| Claves en todo el historial de git | Búsqueda de patrones (llaves privadas, `ghp_`, `sk-`, `AKIA`, etc.) | 0 hallazgos. Gitleaks no se pudo bajar (GitHub lo bloqueó desde el entorno). |
| Librerías con fallas conocidas | `npm audit` | Antes: 2 moderadas (`eslint`). Ahora: 20 (15 moderadas, 5 altas), **todas en herramientas de prueba** (`firebase`, `firebase-tools` y `@firebase/rules-unit-testing`, para Node). No se publican con la app. Los «arreglos» que propone npm son versiones más viejas, así que se aceptan. |
| Reglas de Firebase | Emulador de Firestore + `pruebas/reglas.mjs` (**424 pruebas**, 5 nuevas, todas bien en la corrida del 17 de diciembre de 2026) | Incluye pruebas de autorización y mediciones del límite de 1000 expresiones con cuentas propias. |
| La app con navegador | Playwright (`pruebas/prueba.mjs`; 867 bien y 0 mal en la última pasada) | Todas pasan. Incluye texto con HTML malicioso en compras, artículos y líneas. |

## Qué se encontró y se arregló
1. **Las reglas dejaban leer casi todo a cualquier persona con sesión** (Equipos, Vehículos, compras, reuniones), aunque la pantalla dijera «sin acceso». Ahora cada módulo se lee solo con su nivel.
2. **Cualquiera con una cuenta nueva podía entrar sin confirmar su correo.** Ahora las reglas exigen el correo confirmado.
3. **Las personas de prueba (clave pública) mandaban igual que las reales.** Ahora la Jefe (con cuenta propia) puede apagarlas desde el panel; las reglas lo hacen cumplir.
4. **El Gerente manejaba códigos y personas.** Ahora solo la Jefe, y la Jefe no puede tocar a otra Jefe ni al Gerente.
5. **La Jefe podía editar compras ya autorizadas y borrar compras y movimientos.** Ahora cada paso solo cambia sus campos y el rastro de lo gastado no se borra.
6. **Una regla de Compras se pasaba del límite de 1000 expresiones de Firebase** y habría impedido a una Bodega recibir una compra. Se rehízo revisando primero lo barato (el estado).
7. **Texto sin limpiar en «Recibir la compra»** (el nombre de un artículo se pegaba como HTML). Se arregló y hay una prueba de ataque que falla sin el arreglo.
8. **Nombres que empiezan con `=`, `+`, `-` o `@`** en el Excel de personas (se vuelven fórmulas al abrirlos en Excel): se rechazan.
9. **Clave mínima de 6 caracteres:** ahora la app pide 10.
10. **Quien solo pide material veía todo lo de los demás:** ahora, con cuenta propia, solo ve lo suyo, y no ve los movimientos de la bodega.

## Segunda revisión (con Opus) y lo que se arregló
Una revisión aparte sobre `desarrollo` encontró lo siguiente; todo está arreglado y con pruebas que **fallaban antes del arreglo**:
1. **Gerentes y Jefes solo se crean desde la consola de Firebase.** Antes una cuenta robada de la Jefe podía invitar o crear códigos de Gerente y Jefe. Ahora las invitaciones y el Excel los rechazan y `codigosDireccion` no se puede crear desde la app.
2. **Avisos al teléfono cerrados.** Los teléfonos ya no están en Firestore: los guarda el Worker de avisos en Cloudflare KV. El Worker exige el token de Firebase en cada pedido, **saca el rol de la base** (no de lo que diga la app), respeta el interruptor de las personas de prueba y limita los avisos por cuenta (20 por minuto, 300 por día). Nadie lee ni borra los teléfonos de otros.
3. **Compras «sin autorizar» nacen sin revisar**, y el valor de cualquier compra se valida (número, no negativo, no menor que la suma de sus líneas).
4. **El historial de las compras solo crece** en cada paso (decidir, comprar, recibir, revisar): no se vacía ni se cambia una línea vieja.
5. **Pausar una cuenta ahora sí la detiene** también en novedades de vehículos, y el código de rol exige el correo confirmado.
6. **La bodega deja rastro:** cada cambio de cantidad de un artículo viene con su movimiento en la misma escritura y con la diferencia exacta; los pedidos de material solo se entregan o se cierran y nunca cambian de dueño.
7. **Las compras de un Gerente las decide otro Gerente.** Respaldo: si la Jefe no responde en 2 días, el Gerente puede autorizar o rechazar lo que pidió otra persona. Cada compra guarda el correo de quien la pidió y la hora del servidor.
8. **Los avisos de la campana llevan la cuenta de quien los crea** (no se escriben a nombre de otra persona), solo los campos de siempre y textos de largo razonable.
9. **La asistencia y el viaje son por persona:** cada profesional decide solo su asistencia y cada conductor solo su viaje (llevan el correo de a quién le toca).
10. **Quien decide una compra deja su correo** (`autorizaCorreo`, `revisadaPorCorreo`): el nombre escrito no se puede usar para hacerse pasar por otra persona. La segunda firma no puede cambiar el nombre de la primera.
11. **Los permisos extra solo valen en su rol** (`compra` en Bodega, `actas` en Soporte, `encargada` en Administrativo) y **las cotizaciones deben ser fotos JPEG**.
12. **SheetJS (Excel) subido de 0.18.5 a 0.20.3** (la vieja tenía fallos al leer archivos de otras personas).
13. **Financieros:** solo la Gerente Financiera, el Contador y la Profesional Contable ven todo el inventario; las asistentes y auxiliares de contabilidad quedaron como Colaboradores (solo ven lo suyo).
14. **Límite de 1000 expresiones:** se hicieron más baratas las consultas de nivel y de las tareas de reunión; hay pruebas con cuentas propias de cada paso pesado.

## Tercera revisión: las 3 bodegas (reglas nuevas)
Cada movimiento y cada pedido de material guardan su bodega (Riohacha, Guamal o Bogotá), y si un pedido sale de otra bodega queda escrito por qué. Lo que cambió en `firestore.rules` (todo con pruebas en `pruebas/reglas.mjs`):
1. **Movimientos (crear):** `bodega` es obligatoria, es una de las 3 y **es la misma de su artículo** (un artículo viejo sin bodega deja pasar). Si trae `bodegaOtra` (traslado), también es una de las 3. Si trae `bodegaPedida` distinta de `bodega` (se atendió el pedido de otra bodega), debe traer `motivoBodega` de 5 a 160 letras. Un movimiento sin bodega, con «Medellín» o con «riohacha» (minúscula) ya no se crea.
2. **Pedidos (crear):** `bodega` obligatoria y una de las 3 (sin bodega o «bogota» no pasa).
3. **Pedidos (entregar o cerrar):** además de `estado`, `entregadaPor`, `fechaEntrega` y `motivo` se permiten `bodegaSurte`, `articuloSurteId` y `motivoBodega`, y **la bodega del pedido no se puede cambiar**. Si `bodegaSurte` no es la pedida, hace falta el motivo (5 a 160 letras). Un pedido viejo sin bodega se entrega sin motivo. Quien solo pide no puede poner esos campos.
4. **Nada reescribe historiales** y Bodega con cuenta propia sigue sin poder editar ni borrar movimientos.
5. **Lo que NO miran las reglas (solo la app):** la bodega de cada línea de una compra (`lineas[i].bodega`), a qué bodega llegó lo recibido (`lineaArticuloId`), que `articuloSurteId` sea el artículo del que salió lo entregado y que `solicitudId` de una compra exista. Se dejó así para no gastar el margen de las reglas (ver el punto siguiente).
6. **Límite de 1000 expresiones, antes y después:** se midió cuánto margen quedaba agregando relleno (K ≈ 20 expresiones de más por regla marcada). **K antes = 2 y K después = 2**: las reglas nuevas no gastaron margen. **La regla más justa es la de crear una compra del Gerente general**, que ya estaba así y no se tocó. El margen es corto (unas 40 expresiones): hay que medirlo de nuevo antes de agregar condiciones a esa regla.
7. **Pruebas de reglas: 265, todas bien.** Incluyen la siembra de los datos de ejemplo versión 20 con la Jefe de prueba y una entrega desde otra bodega en un solo lote (pedido, artículo, movimiento y aviso) con cuenta propia de Bodega.

**Publicar reglas y app juntas (importante).** Reglas nuevas con la app vieja = **no se crean pedidos ni movimientos** (la app vieja no manda `bodega`). App nueva con reglas viejas = falla «Entregar» desde otra bodega (las reglas viejas no aceptan los campos nuevos del pedido). Por eso se pegan las reglas en Firebase justo antes de pasar la app a `main`, y se entra una vez con cada nivel. Además, **al subir los datos de ejemplo a la versión 20, la primera vez que entre la Jefe de prueba a la demo publicada se borran y recargan los datos de prueba** (avisar antes).

**Historial completo de carros y artículos:** se arma en pantalla con datos que ya existen y **no escribe nada nuevo**; por eso no cambió ninguna regla de Vehículos ni se le dieron permisos nuevos al Conductor.

## Cuarta revisión: plantillas de rol, auditoría, Workers y contraseñas
Sale de la investigación de 7 términos (roles dinámicos, requerimientos, cumplimiento, contraseñas, límite de uso, CORS y PostgreSQL). Qué se hizo y qué no:

**1. Roles y permisos dinámicos → «plantillas de rol» (hecho)**
- Nuevas colecciones: `plantillasRol` (rol base + niveles por módulo + extras) y `auditoriaPermisos` (quién le cambió qué a quién, antes y después). Las lee y escribe solo la Jefe con cuenta propia; la persona de prueba (clave pública) no.
- Aplicar una plantilla **copia** rol, permisos y extras al perfil (`usuarios/<uid>`). Las reglas siguen leyendo el perfil como antes: **no hay llamadas nuevas a la base** en las reglas pesadas y las pruebas de cuentas propias (límite de 1000 expresiones) siguen pasando.
- Una plantilla **nunca** es de Jefe ni de Gerente, y sus niveles pasan por la misma función `permisosOk` que los permisos por persona. `usuarios` solo suma el campo `plantillaId` (texto de hasta 40 letras).
- **Límite conocido de la auditoría:** la app escribe la línea de auditoría en el mismo lote que el cambio, y la regla la deja crear solo con la cuenta de la Jefe y sin tocarla después (nadie la edita ni la borra). Pero la regla **no obliga** a que exista: eso costaría llamadas a la base por cada persona del lote. Quien llame directo a la API de Firebase con la cuenta de la Jefe podría cambiar un perfil sin dejar línea. Por eso a la Jefe y al Gerente general les conviene la doble verificación.
- Se probó que se puede aplicar una plantilla a **200 personas en un solo lote** (400 escrituras). La app lo hace por tandas de 200.
- Los 15 roles base, los niveles y la separación de funciones («nadie autoriza lo suyo») **siguen fijos en las reglas**. Roles 100 % dinámicos se descartaron (gastarían las 1000 expresiones y las 10 lecturas por solicitud).

**2. Límite de uso en los dos Workers (hecho)**
- El límite ahora va **antes** de leer Firestore (quien ya se pasó no cuesta lecturas). En avisos solo para `/avisar`.
- Si existe el enlace `LIMITE` (Cloudflare Rate Limiting) se usa para el minuto; si no existe o falla, se sigue con el conteo en memoria de siempre. El conteo por día sigue en memoria (aproximado: Cloudflare puede tener varias copias del Worker).
- Los límites del agente son 8 por minuto y 150 por día; los de avisos, 20 y 300 (no son iguales).

**3. CORS en los dos Workers (hecho)**
- La lista de páginas permitidas se puede poner en la variable `ORIGENES` (sin volver a programar). Sin `ORIGENES` queda como la demo (GitHub Pages y «localhost»); con `ORIGENES`, «localhost» solo pasa si se pone `MODO_PRUEBAS = 1`.
- El origen `null` no pasa. Se deja pasar el encabezado `X-Firebase-AppCheck` (App Check todavía **no** se exige).
- CORS no reemplaza al token: quien llame sin navegador igual necesita el token de Firebase.
- **Riesgo de la demo:** `jrivadeneiramejia1-source.github.io` es el mismo origen para todas las páginas de esa cuenta. La app real necesita su propio dominio.

**4. Contraseñas (hecho lo de la app; lo demás es configuración)**
- Firebase guarda las claves con hash (scrypt modificado); la app nunca las ve ni las guarda. No se programó ningún cifrado propio (sería peor).
- La app ahora traduce el error de la política de contraseñas de Firebase (`auth/password-does-not-meet-requirements`; **por confirmar con una prueba real**).
- **Falta configurarlo en la consola de Firebase** (la regla de 10 caracteres de `app.js` solo se revisa en la pantalla): política de contraseñas con modo Require. Ver la «Lista antes de pasar a uso real» de la guía. Doble verificación (MFA) y Entra ID quedan por decidir.

**5. Requerimientos (hecho)**
- Carpeta `docs/requisitos/` con la plantilla, un ejemplo (Compras), preguntas de entrevista y los requisitos no funcionales por definir, y la plantilla de issue «Requisito». Crear los issues de verdad necesita el «sí» de Jeiler.

**6. PostgreSQL (decisión, sin código)**
- No conviene migrar: se perderían el tiempo real, el trabajo sin conexión y las pruebas, y las cifras de la empresa caben en Firestore si se sacan las fotos de los documentos y se lee solo lo que cambió. Si Contabilidad pide reportes que el Excel no da, la opción es una **copia de solo lectura** en PostgreSQL.

**7. Cumplimiento (Ley 1581): revisión jurídica pendiente**
- La app ya tiene pantalla de aviso y autorización. El texto sigue marcado como borrador hasta que Jurídica lo revise y complete.

## Quinta revisión: carro asignado, «cada quien ve lo suyo», compras solo de quien las pide, Hay / No hay y funciones
Cambios de `firestore.rules` (todos con pruebas en `pruebas/reglas.mjs`, 321 en total; las de ataque nuevas **se vieron fallar con las reglas anteriores** y pasan con las nuevas):
1. **Carro asignado.** Cada carro lleva `conductor` (nombre) y `conductorCorreo` (el correo del conductor, el que Firebase lee en el token). Solo Transporte, Bodega y la Jefe lo cambian, **los dos juntos** y con forma de correo. El Conductor ya no puede cambiar `conductor` en su salida (antes sí) y solo registra salidas y llegadas de **su** carro.
2. **Novedades, tanqueos y salidas o llegadas** guardan `conductorCorreo`, copiado del carro, y la regla exige que sea el del carro. Quien solo reporta (nivel «reporta») solo crea registros de su carro. Aprobar una reserva copia el correo del carro escogido.
3. **El Conductor lee solo lo de su carro** (carros, novedades, tanqueos, salidas y llegadas) y de las reservas, las que pidió él o son de su carro. **Vale también para las personas de prueba.** La app pide cada lista con el filtro «conductorCorreo == mi correo» (o «pideCorreo» en reservas); una lista sin filtro la niega Firebase (prueba con `getDocs`). Transporte, Bodega, la Jefe, el Gerente y Consulta ven todo.
4. **Compras solo de quien las puede pedir:** Jefe, Gerentes, Bodega, Compras y la Coordinadora. Quien solo pide material, y Financiero y Consulta, ya no crean compras (siguen pidiendo material).
5. **Bodega «Hay / No hay».** Quien solo pide material ya **no lee `articulos`** (ahí están cantidad y costo); lee `disponibilidad/<id>` = `{ nombre, categoria, unidad, bodega, codigo, hay }`. Bodega o la Jefe la escriben **en el mismo lote** que cambia el artículo y la regla exige que `hay` sea cierto solo si el artículo queda con más de 0. Al borrar un artículo se borra su disponibilidad.
6. **Funciones sueltas por persona** (`usuarios/<uid>.funciones` = `pideCompra`, `veCantidades`, `veTodosCarros`, cada una verdadero o falso): solo la Jefe (nunca a sí misma ni a un Gerente) las pone; la regla `fn()` usa la marca y, sin marca, lo del nivel. Las plantillas de rol también las llevan. Cada cambio deja su línea en `auditoriaPermisos`.

**Límite de 1000 expresiones, antes y después.** Método para repetirlo (scripts en la carpeta temporal de la sesión, no en el repo): se copian las reglas, se agregan N «bloques de relleno» (cada uno, 10 comparaciones `1 == 1`, unas **52 expresiones**) al `return` de `creaCompra` (o a la rama de Bodega de `articulos update`) y se corren los casos pesados con **cuentas propias**: el Gerente general crea una compra autorizada de 5 líneas con 3 cotizaciones, y Bodega pide una compra igual y guarda un artículo. **K = el mayor N que todavía pasa.**
| Regla | K antes | K después de la fase 4 | K después de la fase 5 |
|---|---|---|---|
| `creaCompra` | 7 | 7 | 7 |
| `articulos update` (Bodega) | 10 | 10 | 10 |
(Esta vez se midió con bloques de unas 52 expresiones, no de 20 como en la tercera revisión: los números no se comparan entre revisiones, pero el margen no bajó en ninguna fase. La compra del Gerente general sigue siendo la regla más justa.) Otra cosa que se midió: **un lote solo puede mirar 20 documentos**; por eso «Recalcular “Hay” y “No hay”» va por tandas de 15 artículos (una prueba lo comprueba: 20 de una sola vez se niegan).

**Riesgos que quedan (dicho claro):**
- **Un carro por conductor** solo lo cuida la app (al asignar, el otro carro de esa persona queda sin conductor en el mismo lote). Las reglas no pueden contar documentos.
- **Disponibilidad desfasada:** la regla no obliga a que el lote del artículo traiga su disponibilidad; quien llame a la API directo podría dejarla vieja. Mitigación: botón «Recalcular» de la Jefe. Las rutas de la app que cambian un artículo (movimientos, entradas, compras, traslados, Excel, copiar y borrar) pasan todas por una sola función que la agrega.
- **Historia vieja:** si un carro cambia de conductor, el nuevo ve lo que pase de ahí en adelante, no lo anterior.
- **Lo que el Conductor aún ve de otros carros:** las placas y conductores de los viajes de Reuniones, y los avisos de la campana (pendiente por destinatario).
- **Rafael Ospino y Hernán Brito** (conductores inventados) tienen correos que **no** llevan la forma «rol.nombre@example.com»: así nadie puede hacerse pasar por ellos aunque se registre en Firebase.
- Con la demo pública, las funciones solo se pueden probar con una cuenta propia de Jefe (las personas de prueba usan siempre lo de su rol).

**Publicar reglas y app juntas (importante).** Reglas nuevas con la app vieja = el Conductor y quien solo pide ven «sin permiso» (la app vieja pide las listas sin filtro) y no se crean novedades, tanqueos ni salidas (falta `conductorCorreo`). App nueva con reglas viejas = falla «disponibilidad» y las compras de quien ya no las puede pedir. Se pegan las reglas en Firebase justo antes de pasar la app a `main` y se entra una vez con cada nivel. **Al subir los datos de ejemplo a la versión 23, la primera vez que entre la Jefe de prueba a la demo publicada se borran y recargan** (avisar antes de la presentación).

## Sexta revisión: matriz de roles (cada quien solo lo suyo)
Plan en `.planes/plan-matriz-de-roles.md`. Todo lo siguiente lo **cumplen las reglas de Firebase**, no solo la pantalla; las pruebas de ataque **se vieron fallar con las reglas anteriores** (en `pruebas/reglas.mjs`, secciones «Matriz, fase 2 a 6»; hoy **351 pruebas de reglas bien**).
1. **Bodega fuera de Vehículos.** El rol Bodega pasa a «Vehículos: sin acceso» (no lee, no aprueba, no revisa novedades, no registra salidas). En Reuniones ya no informa qué carros hay (solo Transporte). Si hace falta, la Jefe le da el nivel a una persona (cuenta propia). Colaborador y Financiero pasan a «Reuniones: sin acceso».
2. **Aprobar no es ejecutar.** Transporte (nivel «autoriza») aprueba pedidos de carro, asigna conductor, revisa novedades, cambia documentos y manda al taller, pero **no crea salidas ni llegadas** y no puede poner un carro «en uso» (el estado solo pasa entre disponible y en taller, o se queda igual). La salida y la llegada las registra el Conductor **de ese carro**, la Jefe, o quien tenga la función `registraSalidas` (la da solo la Jefe; por defecto nadie).
3. **Funciones nuevas** (`usuarios/<uid>.funciones`, solo las pone la Jefe): `registraSalidas` y `pideCarro` («Puede pedir un carro»; sirve si la persona ve Vehículos).
4. **Quien solo pide material lee solo lo suyo, también las personas de prueba.** Se quitó la excepción `esPrueba()` de `veLoSuyo()`: compras y pedidos se leen por `pideCorreo` (o `pideUid`, lo viejo). Una lista sin filtro la niega Firebase. Los pedidos nuevos guardan `pideCorreo` (igual al del token).
5. **El Gerente sí pide material** (decisión de Jeiler): las reglas ya lo permitían; se ajustó la pantalla.
6. **Quien compra no recibe.** Al registrar la compra queda `compradaPorCorreo` (igual al del token) y esa persona no puede pasarla a «recibido»; la Jefe sí puede todo. Las compras viejas, sin ese campo, las recibe cualquier Bodega.
7. **La Jefe no autoriza compras** (ya era así; las autoriza la Coordinadora y el Gerente general). Se deja como estaba y con sus pruebas.
8. **Pantalla:** Inicio muestra solo los módulos que la persona puede usar (sin candados); quien solo pide no ve «Compras» si no puede pedirlas ni tiene compras suyas, y sus cifras son «Lo que no hay» y «Tus pedidos en espera»; Consulta ve Resumen y Reportes de carros (solo ver).

**Límite de 1000 expresiones, antes y después** (mismo método de siempre: bloques de relleno de unas 52 expresiones; K = el mayor número de bloques que todavía pasa; script en la carpeta temporal de la sesión, no en el repo; casos pesados con cuentas propias):
| Regla | K antes | K después |
|---|---|---|
| `creaCompra` | 7 | 7 |
| `actualizaCompra` (el paso más justo es comprar) | 12 | 12 |
| `entregas create` (salida del Conductor con reserva) | 4 | **6** |
| `vehiculos update` (salida del Conductor) | 3 | **7** |
| `vehiculos update` (Transporte cambia documentos o conductor) | 6 | **8** |
Los de vehículos **subieron** porque `esDemo()` se evalúa una sola vez al principio de `vehiculos update` y se quitó la lista de niveles repetida en `entregas create` (`sacaCarro()` ya la implica). Con la función `registraSalidas` la salida de Transporte también cabe (probado). La compra del Gerente general sigue siendo la regla más justa.

**Publicar reglas y app JUNTAS (importante).** Reglas nuevas con la app vieja = Bodega verá «sin permiso» en Vehículos, Transporte verá un botón de salida que falla, quien solo pide no cargará sus pedidos (la app vieja pide las listas sin filtro por correo) y «recibir» no dejará pasar la marca de quién compró. App nueva con reglas viejas = fallan los pedidos filtrados por correo y no se guarda quién compró. Se pegan las reglas en Firebase justo antes de pasar la app a `main` y se entra una vez con cada nivel. **Los datos de ejemplo suben a la versión 24: la primera vez que entre la Jefe de prueba a la demo publicada se borran y recargan** (avisar antes de la presentación).

**Riesgos que quedan (dicho claro):**
- La Jefe **de prueba** (clave pública) puede escribir casi todo, también compras en cualquier estado: hace falta para cargar y reiniciar los datos de ejemplo. En la app real se apagan las personas de prueba.
- Los avisos de la campana siguen leyéndose por todos (F13 del plan, queda pendiente).
- El Conductor aún ve las placas y conductores de los viajes de Reuniones.
- Los gastos por mes cortan por la fecha en hora universal (`AAAA-MM-DD` del texto ISO): un registro de las 7 p. m. del último día del mes en Colombia puede caer en el mes siguiente.
- Las reglas no pueden contar documentos: «un carro por conductor» y «que el carro no esté ya reservado» los cuida solo la app.

## Séptima revisión: fotos con sello (cámara de la app)
Las fotos de novedades, tanqueos, salidas y llegadas, la factura de una compra y la lista firmada de un acta llevan un sello dibujado (fecha, hora y GPS) y dos datos nuevos, opcionales, que las reglas de Firebase revisan:
- **`fotoInfo`:** cuándo se tomó, latitud, longitud, precisión en metros, por qué no hay GPS y si se tomó en la app. Las reglas exigen los tipos y rangos correctos (por ejemplo, la latitud entre -90 y 90) y rechazan campos de más.
- **`servidorEn`:** la hora del servidor de Firebase al guardar. Nadie la puede inventar desde el teléfono; sirve para ver si una foto se guardó mucho después de tomada.
- **Reservas de carro:** `decideEn` y `canceladaEn` aceptan el día solo (las viejas) o el día con hora universal.
- **Privacidad:** la app no busca el nombre del lugar ni manda nada a internet: solo guarda las coordenadas. El mapa (OpenStreetMap) se abre en otra pestaña **solo cuando alguien lo toca**.
- **Límite que queda:** el sello y las coordenadas los pone la app del teléfono; una persona con conocimientos podría falsear el GPS o la hora del teléfono. Por eso existe `servidorEn` (la hora del servidor no se falsea). En la demo todas las coordenadas de ejemplo son inventadas.
- **Pruebas:** `pruebas/camara.mjs` (con cámara y GPS falsos del navegador) y las pruebas de ataque de `pruebas/reglas.mjs`.
- **Publicar reglas y app JUNTAS** (las reglas nuevas con la app vieja no dañan nada porque los campos son opcionales; la app nueva con reglas viejas falla al guardar fotos con `fotoInfo`).

## Octava revisión: sedes, informe semanal y cámara del teléfono
Planes en `.planes/plan-sedes-perfiles-camara.md` y `.planes/plan-informes-reunion.md`. Todo lo siguiente lo **cumplen las reglas de Firebase**, no solo la pantalla (con pruebas en `pruebas/reglas.mjs`):
- **Sedes (Bogotá, Riohacha y Guamal) en Vehículos y Equipos:** cada documento lleva su `sede` (los viejos sin sede valen como Bogotá). Transporte y el Encargado de equipos leen y manejan **solo su sede**, salvo con el permiso extra **`todasSedes`**, que solo vale en los roles de carros y de equipos. La Jefe, el Gerente, Soporte y Consulta ven las 3. Solo la Jefe pasa un equipo de una sede a otra. La app pide las listas filtradas por sede o por conductor: **una lista sin filtro la niega Firebase**.
- **Informes semanales (`informesSemanales`):** cada coordinador lee, escribe y envía **solo el suyo** (el `autor` no se puede cambiar); la Jefe y los Gerentes leen todos; solo se borra un borrador propio (o la Jefe). Escribir exige la función «Da informe semanal». Los textos tienen límite de 2000 letras y las cifras un máximo de 10.
- **Cámara del teléfono:** `fotoInfo.origen` acepta ahora `telefono` (foto de la cámara nativa hecha hace menos de 3 minutos, según su fecha EXIF o la del archivo). Sigue valiendo la hora del servidor (`servidorEn`) como prueba de cuándo se guardó. Una foto de la galería queda marcada «archivo», no «teléfono».
- **Avisos por sede:** la campana y las notificaciones al teléfono respetan la sede (`avisos.sede`, opcional).
- **Cuadre, Consultar e informes:** son de **solo lectura** (no escriben nada en la base); calculan sobre lo que cada persona ya puede leer.
- **Publicar reglas, app y Worker de avisos JUNTOS:** pegar `firestore.rules` en Firebase y volver a pegar `avisos/worker.js` en Cloudflare. Con reglas viejas y la app nueva fallan los informes semanales y las fotos con origen `telefono`.
- **No se probó con servicios reales:** las reglas en el Firebase real, el Worker de avisos en Cloudflare, el cambio de sede con cuentas propias y la cámara del teléfono en teléfonos reales (Android y iPhone).

## Novena revisión: robot de automatizaciones (`robot.automatizaciones@example.com`)
- **Identidad fijada por UID:** igual que el buzón, `esRobotAuto()` en `firestore.rules` exige el correo `robot.automatizaciones@example.com`, inicio con clave (`password`) y que su `uid` coincida con el guardado a mano en `ajustes/automatizaciones` (colección bloqueada a lectura y escritura desde clientes). Otro UID con el mismo correo no entra.
- **Permisos mínimos del robot:** solo lectura en las colecciones necesarias para reportes/copia (`proyectos`, `articulos`, `movimientos`, `solicitudes`, `compras`, `equipos`, `hojas`, `vehiculos`, `novedades`, `tanqueos`, `reuniones`, `usuarios`, `ajustesApp`), leer y actualizar únicamente los campos de estado de `correos` (`estado`, `enviadoEn`, `intentos`, `error`, `ultimoIntento`), y leer/escribir `alertas` y `estado/automatizaciones`. No puede crear compras, editar ni borrar `usuarios`, ni borrar documentos.
- **Cola `correos` cerrada:** nadie con sesión normal puede leer, editar ni borrar `correos`; cada rol solo puede crear los tipos de correo de las transiciones que le corresponden (`rolCreaCorreo()`), siempre en estado `'pendiente'`, enlace interno `#/inventario/(compras|pedidos)/...` y máximo 100 filas. El robot valida destinatarios contra perfiles activos (o personas de prueba si siguen activas) antes de enviar.
- **Sin aprobar por correo ni datos sensibles en Sheets:** los correos solo llevan el botón «Revisar en la app» (sin enlaces de aprobación); `copiarASheets()` excluye cédulas, firmas, fotos base64 y tokens. `estado/automatizaciones` solo permite `get` (no `list`) a Jefe, Administrador y el robot.

## Décima revisión (17-dic-2026): hallazgos 3, 4, 9 y 10 de la auditoría
- **#3 Líneas de pedido fijas (`solicitudes`):** los pedidos nuevos con `lineas` nacen con la lista paralela `entregas` (del mismo tamaño, tope 100); al entregar, las reglas exigen `lineas == antes().lineas` y solo dejan tocar `entregas`, mientras `entregaAsentada()` verifica `entregas[i].entregado + cantidad`. Pedidos viejos sin `entregas` siguen con la rama anterior.
- **#4 Recepción completa en compras:** una compra de 2 o más líneas solo pasa a `recibido` si trae su lista `recepcion` completa (una entrada por línea).
- **#9 Cantidades inválidas (sin bucles en reglas):** `cantLinea()` en `inventario.js` acota las cantidades a enteros `1..99.999` (si no, `0`) para evitar negativos o `NaN` en faltantes/totales, y el **Cuadre** (`cuadre.js`) alerta «Pedido con cantidad inválida» en pedidos y compras con enlace al registro.
- **#10 Cola de correos tolerante a fallos:** en `automatizaciones/n8n/logica.js`, filas que no sean objetos se descartan y un correo mal armado queda en `error` sin detener el envío de los demás.

## Aviso de privacidad (17-dic-2026)

- Con el aviso activo, `esCuenta()` exige la versión mínima para acceder a datos de trabajo. La persona conserva el acceso a su propio perfil para aceptar. Las personas de prueba siguen con sus permisos habituales.
- Solo la cuenta dueña, activa y con correo confirmado, puede guardar `privacidad`. El mapa guarda únicamente una versión entera vigente que no retrocede y la hora del servidor. El interruptor queda apagado en la demo, tanto en `config.js` como en `firestore.rules`.
- Las pruebas de ataque vuelven a fallar al retirar en copias temporales las protecciones correspondientes. Se comprobó la lectura y escritura sin aceptar, fecha inventada, las cinco versiones inválidas, bajar de 2 a 1, agregar un campo al mapa, cambiar el rol al aceptar y escribir la aceptación desde otra cuenta, incluso la de Administrador.

**Margen de las 1000 expresiones.** Se midió con cuentas propias y bloques de diez comparaciones. K es el mayor número de bloques que permite la operación. El valor anterior sirve para ambas columnas de partida porque el interruptor aún no existía. Se verificó que las tres operaciones pasan con K = 0 y que K + 1 se niega por el límite de expresiones.

| Operación | K antes (`false` / `true`) | K después (`false`) | K después (`true`) |
|---|---:|---:|---:|
| Gerencia autoriza su compra de 5 líneas y 3 cotizaciones | 4 / 4 | 4 | 4 |
| Bodega pide una compra de 5 líneas y 3 cotizaciones | 4 / 4 | 4 | 3 |
| Bodega guarda un artículo con su existencia | 10 / 10 | 10 | 10 |

Se mantiene la verificación general en `esCuenta()`. La única caída fue de un bloque, en el pedido de compra de Bodega.

## Revisión T5a (17-dic-2026)

- **#1 Compras largas.** La hoja de autorización muestra el total declarado junto a la suma de las líneas. Una diferencia desactiva **Autorizar** y aparece en **Cuadre** si hay más de cinco líneas. Cuadre compara en pesos enteros. Firestore exige que, en una lista larga, el total cubra por separado cada una de las primeras cinco líneas. La suma completa y el valor máximo de todas las líneas requieren un servidor de confianza. Pendiente según la decisión de n8n/NAS o plan de pago.
- **#2 Pagos.** Al registrar la compra, si el valor aproximado estaba dentro del monto vigente de la Coordinadora, el pago también debe estar dentro de ese monto. Se conserva el tope de 1,5 veces y la confirmación del proyecto cuando aplica. El formulario bloquea el guardado y muestra cómo pedir una nueva autorización.
- **#5 Correos.** `getAfter` lee la operación como queda al final del lote, con hasta una lectura adicional. La colección, el estado, el monto y el proyecto guardado deben corresponder al aviso. Los pedidos usan la colección `solicitudes` y total cero. Las compras usan `valorAprox`, que coincide con `totalConfirmado` al confirmar una cotización. Los demás campos del mensaje quedan pendientes de verificar en el robot.
- **#6 Clave temporal.** `esCuenta()` bloquea el acceso a datos de trabajo mientras esté marcada la clave temporal. La cuenta conserva acceso a su propio perfil. La pantalla de cambio de clave se abre antes de suscribirse a los datos de trabajo. Firestore comprueba la marca del perfil. Verificar que la clave cambió en Firebase Auth requiere un servidor de confianza.

Las pruebas locales verifican el rechazo de un total inferior al de una de las primeras cinco líneas, de un pago fuera de su tope, de los correos con operación ausente o datos incompatibles y de la lectura de datos con clave temporal pendiente. Pasaron los lotes de los siete tipos de correo y la entrega con tres salidas de Bodega o dos de Jefatura más el correo. Se probó con las reglas nuevas activas.

En Chrome pasaron las 23 comprobaciones de F4 y las 38 de roles y clave temporal. En F3 pasaron 36 comprobaciones. La de velocidad de 100 líneas superó los 300 ms con el código anterior (579 ms) y con el actual (366 ms en la corrida sin el emulador).

**Margen de las 1000 expresiones.** K es la cantidad máxima de bloques de diez comparaciones que admitió cada operación con cuenta propia. Todos los casos pasaron con K = 0 y se rechazaron en K + 1 por el límite. Se midió con el aviso de privacidad apagado y encendido.

| Operación | Apagado (antes → después) | Encendido (antes → después) |
|---|---:|---:|
| Gerencia crea una compra autorizada de 5 líneas y 3 cotizaciones | 4 → 4 | 4 → 3 |
| Bodega pide una compra de 5 líneas y 3 cotizaciones, con correo | 4 → 3 | 3 → 3 |
| Bodega pide una compra de 6 líneas y 3 cotizaciones, con correo | 8 → 7 | 8 → 6 |
| Bodega guarda un artículo con su existencia | 10 → 10 | 10 → 9 |
| Bodega registra la recepción de una compra de 6 líneas | 10 → 10 | 10 → 10 |
| Compras registra un pago de 7 millones sobre 6 autorizados | 9 → 8 | 9 → 8 |
| Creación del correo por autorizar en el lote de compra | 9 → 7 | 9 → 6 |
| Creación del correo sin entrega en el lote de pedido | 9 → 6 | 9 → 6 |

La comprobación de la clave sigue en `esCuenta()`. Agregar solo esa condición a la versión anterior mantuvo K = 9 para los dos correos con el aviso apagado. Con el aviso encendido, bajó de 9 a 8 para los correos y de 8 a 7 para la compra de Bodega de seis líneas. Los lotes siguen admitiendo la verificación completa del correo.

## Revisión del 17-dic-2026: estado de los 12 hallazgos de Astra (informe en `memoria-ia\puente\tareas\2026-12-17-informe-astra.md`)

| # | Hallazgo | Estado | Cómo quedó |
|---|---|---|---|
| 1 | Compras de más de 5 líneas sin comprobar el total | **Parcial** | La hoja muestra el total declarado y la suma de las líneas; si no coinciden, «Autorizar» se bloquea; Cuadre lo marca; las reglas exigen que el total cubra cada una de las 5 primeras líneas. La suma completa de 100 líneas **no se puede hacer en las reglas** (no hay bucles): necesita un servidor de confianza (n8n/NAS o Cloud Functions, que pide plan de pago). |
| 2 | El pago final pasa el monto del Gerente | **Arreglado** | Si la Coordinadora autorizó (valor aproximado dentro del monto del Gerente), el pago real tampoco puede pasar ese monto; si no, hay que pedir nueva autorización. Reglas y pantalla. |
| 3 | Bodega cambia lo pedido al entregar | **Arreglado** | (17-dic, commit 4f9f624) las líneas del pedido quedan fijas y las entregas van aparte (`entregas`). |
| 4 | Compra recibida sin recepción completa | **Arreglado** | (commit 67b793f) recepción por línea obligatoria. |
| 5 | Correos con contenido inventado | **Arreglado** | Las reglas exigen que el correo corresponda a una operación que existe (mismo lote), con estado, monto y proyecto coincidentes; y el robot de n8n vuelve a leer la operación antes de enviar y arma el correo con lo que ella dice (si no coincide: «No coincide con la operación», no se envía). |
| 6 | La clave temporal no se comprueba | **Parcial** | Mientras la marca `debeCambiarClave` esté puesta, las reglas no dejan leer ni escribir datos de trabajo. Comprobar que la clave **de verdad** cambió necesita un servidor de confianza: hoy la persona podría apagar la marca sin cambiarla (solo se perjudica a sí misma; el riesgo es que alguien que conoce la clave temporal siga entrando con ella). |
| 7 | Un exCoordinador sigue recibiendo plata | **Arreglado** | El robot revisa el perfil actual (activo, nivel de Inventario) antes de enviar el resumen semanal o la alerta de presupuesto; si no cumple: «destinatario sin permiso». |
| 8 | Avisos al teléfono con permisos viejos | **Parcial** | La app renueva la suscripción al abrir sesión y al cambiar el perfil, la da de baja al salir o si la cuenta se pausa, y la vigencia bajó de 60 a 14 días. Sin servidor, un cambio de permisos puede tardar hasta que la persona vuelva a abrir la app. (Worker no publicado en la real todavía.) |
| 9 | Cantidades inválidas en pedidos | **Arreglado** | (commit 4f9f624) `cantLinea` y Cuadre. |
| 10 | Un correo malo frena la cola | **Arreglado** | (commit 67b793f) cada correo se procesa aparte. |
| 11 | El robot lee documentos completos | **Pendiente** | Las reglas no pueden dejar leer «solo algunos campos». Se arregla separando fotos y firmas de los documentos (Firebase Storage, que **ahora pide plan Blaze de pago**: NO se activa sin el «sí» de Jeiler) o con documentos de informe aparte. Mientras tanto: la cuenta del robot es de la empresa, con clave larga guardada solo en n8n. |
| 12 | Borradores en el navegador | **Arreglado** | Los borradores de pedidos vencen a los 7 días y todos los borradores de trabajo se borran al cerrar sesión o cambiar de persona. |

**Otros cambios de esta revisión:**
- **Interruptor `ENTRAR_CON_GOOGLE`** (`config.js`): demo prendido, real apagado (sin botón, sin separador, sin ayudas que digan «o con Google»; `nube.entrarGoogle` se niega).
- **App Check:** el código está listo y APAGADO (`APPCHECK_SITE_KEY` vacío en `config.js`). Los pasos de consola y las advertencias (el robot de n8n usa la API REST: probar antes de «Enforce») están en `docs/app-check-pasos.md`. El SDK de Firebase sigue en 10.12.2: las pruebas usan un Firebase falso y no pueden validar una versión nueva; se sube con una prueba contra Firebase real.
- **Ley 1581:** pantalla de aviso y autorización (texto BORRADOR en `privacidad.js`) con interruptor `AVISO_PRIVACIDAD` (demo apagado, real prendido) y compuerta en las reglas. Documentos para jurídica: `docs/ley-1581-datos-que-guarda-la-app.md` y `docs/propuesta-borrar-anonimizar-cuenta.md`.
- **n8n:** `armar.mjs` pone la marca «Control REAL» cuando `PERSONAS_PRUEBA` es `false` (flujos `control-real-*.json`, credenciales «Control REAL · …»).
- Notas técnicas detalladas: `docs/notas-seguridad-T5b.md` y `docs/notas-borradores.md`.

## Nombres reales en una demo pública
Por decisión de Jeiler (20-nov-2026), la demo pública lleva los **nombres y cargos de 44 personas del organigrama de la empresa** y su **logo** (marca registrada), para que en la presentación se vea quién es quién. No lleva correos, cédulas ni teléfonos reales (los correos son `@example.com` y los casos son inventados), y la entrada avisa qué es real y qué inventado. Cualquiera que abra la página puede ver esos nombres, porque la clave de las personas de prueba es pública. Si la empresa pide quitarlos: se cambian en `personas.js` (lista `DE_PRUEBA`) y se reemplaza `iconos/`. La app real con datos de la empresa va aparte (copia privada y otro Firebase).

## Qué NO está hecho o no se probó (dicho claro)

El botón «Continuar con Google» se prende o apaga con `window.ENTRAR_CON_GOOGLE` en `config.js` (demo: prendido; app real: apagado). Los pasos para probar el ingreso con Google solo aplican si está prendido.

- **App Check** (que solo la app pueda hablar con Firebase): el código ya está listo y APAGADO (ver arriba); falta la consola (reCAPTCHA v3) y la prueba contra Firebase real. Se activa en la consola (reCAPTCHA v3, gratis) y luego hay que sumar su librería a `nube.js`. Sin eso, quien tenga la configuración pública puede intentar hablar con Firebase directo; lo detienen las reglas, no App Check.
- **OWASP ZAP** (ataque a la app en marcha) y **Gitleaks** no se corrieron (no se pudieron bajar desde el entorno).
- **La cámara con sello** no se probó en teléfonos reales (Android y iPhone), ni el GPS en la calle, ni dentro de WhatsApp o sin señal.
- **Las reglas con el Firebase real:** se probaron en el emulador, no en el proyecto publicado. Hay que pegarlas y entrar una vez con cada nivel.
- **Entrar con Google y los correos de confirmar clave** se probaron con un Firebase falso. Con el real hay que activar Google, autorizar el dominio de la app y probar una vez con un correo de verdad.
- **Total de una compra:** las reglas comprueban la suma de las listas de hasta cinco líneas. Para las listas largas, véase la revisión T5a. Una compra «sin autorizar» nace sin revisar.
- **Avisos de la campana (`avisos`)**: todos los que entran a la app siguen pudiendo **leer** los avisos de todos (cada pantalla muestra solo los suyos); ya no se pueden crear a nombre de otra persona. No llevan montos sensibles más allá de lo que dice la compra. Pendiente cerrarlo por destinatario.
- **El Worker de avisos nuevo no se probó con Cloudflare real:** se probó con un KV, un Firestore y un servicio de notificaciones falsos. Hay que enlazar el KV `AVISOS` en Cloudflare, volver a pegar el Worker (ver README) y volver a activar los avisos en cada teléfono. El límite por cuenta del Worker es aproximado (vive en la memoria de cada copia).
- **Los extras de las personas de prueba** (Ángel con «actas», Solanyi «encargada») siguen fijos en las reglas por su correo.
- **El Firebase SDK de la app** se carga desde `gstatic.com` en la versión 10.12.2 (antigua). Conviene subirla a una versión actual y probar con Firebase real.
- **Reuniones**: con un nivel puesto por la Jefe solo se puede subir o bajar a «solo ver»/«sin acceso». La asistencia y el viaje ya son por persona; las demás tareas (logística, acta) siguen por rol.
- **Respaldo del Gerente a los 2 días:** se probó con fechas del emulador; el reloj es el del servidor de Firebase, pero hay que ver cómo se siente en la práctica (¿2 días corridos o hábiles?).
- **Las tareas de ejemplo de datos-demo** con `creadoEn` como texto no sirven para probar el respaldo: se prueba creando una compra nueva y esperando (o en el emulador).
- **Pedidos de material con varias líneas y préstamo de herramientas (que quedan «por devolver»)** no se hicieron.
- **Las 3 bodegas, sin probar de verdad:** las reglas nuevas con el Firebase real; los Excel nuevos abiertos en Excel o LibreOffice reales; imprimir la orden de compra («ENTREGAR EN») en un celular real; el historial con cientos de registros reales; los avisos al teléfono con los textos nuevos; dos personas sacando lo último a la vez; la clase ABC con datos reales.
- **Cambios de la etapa de mejoras (reglas):** (1) un equipo cuya baja fue rechazada (`bajaPedida: null`) ahora sí se puede dar de baja directo; (2) al corregir un acta con problema, el Encargado puede dejar `notaRevision` vacía (y solo vacía). Las dos se probaron en el emulador, **hay que pegarlas en Firebase**.
- **Guardado seguro:** los movimientos de stock del inventario se guardan con una transacción de Firebase que revisa que nadie haya cambiado el artículo; se probó con un Firebase falso, no con el real. Necesita señal (sin señal avisa y no guarda).
- **Registro con código:** el perfil se crea después de confirmar el correo (así lo exigen las reglas con `email_verified`); el código y el nombre se guardan solo en memoria mientras tanto.
- **Service worker:** ahora también guarda el lector de códigos (`lib/codigos/`) en una caché con versión; el resto de la app sigue sin caché.
- **No se probó:** el respaldo desde internet del motor del lector (`zxing_reader.wasm`), el escáner y la linterna con cámaras reales, la impresión en modo oscuro en papel, tocar una notificación con la app abierta en un teléfono real, y el cambio de llave VAPID con Cloudflare real.
- **Dejado a propósito para el paso a datos reales** (no se hizo en esta etapa de pruebas): apagar las cuentas de prueba en Workers y reglas, cerrar `codigosDireccion`, limitar los permisos de Push y separar las fotos en Storage. Ver la lista al final de `GUIA-DE-LA-APP.md`.

