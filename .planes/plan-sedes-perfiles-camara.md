# Plan: sedes (Bogotá, Riohacha, Guamal), más perfiles, revisión rápida, desplegables y fotos con la cámara del teléfono

Proyecto: `C:\Users\upetrobras\demo control\demo-app-control` (repo PÚBLICO, solo datos inventados; lee su `CLAUDE.md`, `DESIGN.md` y `SEGURIDAD.md`).
Rama: `desarrollo` (ya está al día con `main`). No hagas commit: lo hace Claude al revisar.
Escrito por Claude (planea y revisa) el 8-dic-2026. Lo ejecuta Gemini en Antigravity, **en 2 fases** (una corrida por fase).
Copia este plan en el repo como `.planes/plan-sedes-perfiles-camara.md` (la carpeta `.planes/` es donde van los planes).

Jeiler tiene una **reunión mañana** para mostrar la app: lo más importante es que al entrar con distintos perfiles se note qué ve y qué no ve cada uno.

---

## 1. Lo que pidió Jeiler (en simple)

1. Que Vehículos y Equipos se separen por sede, **como ya hacen las bodegas** (Riohacha, Guamal, Bogotá): alguien de Bogotá no ve lo de Riohacha, alguien de Riohacha no ve lo de Guamal, etc.
2. Más perfiles de prueba (inventados) para mostrarlo: más conductores, más gente de bodega, más encargados de equipos.
3. En Bodega **todos ven las 3 bodegas** (se piden artículos de otra bodega). Eso no cambia.
4. En la revisión antes de salir (15 puntos): botones para marcar **todo bien** o **limpiar** de una vez.
5. Desplegables (como un filtro que se abre) donde haya muchas opciones del mismo tipo. No en todas partes.
6. Equipos más simple y ordenado (copiar ideas de herramientas conocidas de inventario de equipos, sin copiar código).
7. Fotos: la cámara dentro de la app se ve peor que la del teléfono. Usar **la cámara normal del teléfono** y luego ponerle el sello (fecha, hora, GPS, contexto).

Decisiones de Jeiler (8-dic): el Conductor sigue viendo **solo su carro**; Equipos **sí** se separa por sede; fotos con la cámara del teléfono + sello; lo de las sedes lo aplican **la pantalla y también las reglas de Firebase**.

---

## 2. Diseño de las sedes

### 2.1 Valores
- Sede = uno de `window.DEMO.BODEGAS` (`'Riohacha'`, `'Guamal'`, `'Bogotá'`). Exporta también `DEMO.SEDES` (= las mismas 3) para no confundir con bodegas en el código nuevo.
- Cada persona tiene `sede`. **Si no tiene, es `'Bogotá'`** (toda la gente del organigrama está en Bogotá).

### 2.2 Sede de las personas de prueba: va en el correo
- Hoy el correo es `rol.nombre.apellido@example.com` y las reglas sacan el rol con `email.split('[.]')[0]`.
- Las personas nuevas llevan la sede como **segunda parte**: `rol.sede.nombre.apellido@example.com`, con la sede sin tildes en minúscula: `bogota`, `riohacha`, `guamal`.
  Ejemplo: `conductor.riohacha.hernan.brito@example.com`.
- Regla: si `email.split('[.]')[1]` es `riohacha` → Riohacha; `guamal` → Guamal; cualquier otra cosa → Bogotá. Así **los correos actuales no cambian** (Oscar Farfán sigue `conductor.oscar.farfan@example.com` = Bogotá).
- En `personas.js`: `correoPrueba(rol, nombre, sede)` agrega la sede solo si se pasa `sede` (las personas viejas no la pasan). La persona armada lleva `sede` (texto con tilde, 'Bogotá'…).

### 2.3 Sede de las cuentas propias
- `usuarios/<uid>.sede` (una de las 3; si falta, Bogotá). La pone la Jefe en el panel «Personas y permisos» (un desplegable «Sede»). Validarla en las reglas donde se valida lo que la Jefe escribe en `usuarios` (junto a `permisosOk`), y guardarla en `instantanea(u)` / historial de permisos.
- Invitaciones por Excel: si la hoja trae columna «Sede», úsala; si no, Bogotá. (Si complica mucho, deja solo el desplegable del panel y anótalo como pendiente.)

### 2.4 Quién ve qué
**Vehículos** (colecciones `vehiculos`, `novedades`, `tanqueos`, `entregas`, `reservas`):
| Nivel en Vehículos | Ve |
|---|---|
| `reporta` (Conductor) | solo su carro (**como hoy**, por `conductorCorreo`) |
| `autoriza` (Transporte) **sin** el extra `todasSedes` | solo lo de **su sede** |
| `autoriza` **con** el extra `todasSedes` (Wilson Muñoz, Coord. Transporte) | las 3 sedes |
| `jefe`, `ver` (Gerente, Consulta) | las 3 sedes |

**Equipos** (colecciones `equipos`, `hojas`, `tareasEq`):
| Nivel en Equipos | Ve |
|---|---|
| `encargado` **sin** el extra `todasSedes` | solo los equipos, actas y tareas de **su sede** |
| `encargado` **con** `todasSedes` | las 3 |
| `soporte`, `jefe`, `ver` | las 3 |

**Inventario**: no cambia nada en las reglas. Solo: si la persona tiene nivel `bodega` y no ha escogido «mi bodega» en el teléfono, la app abre filtrada en **su sede** (usa el `LS_BODEGA` / `leerMiBodega()` que ya existe en `inventario.js`); puede cambiar a «Todas las bodegas».

**Reuniones**: no cambia.

### 2.5 Extra nuevo `todasSedes`
- En `personas.js` → `EXTRAS`: `{ id: 'todasSedes', roles: ['carros', 'equipos'], txt: 'Ve las 3 sedes', detalle: 'Ve los carros (o los equipos) de Bogotá, Riohacha y Guamal, no solo los de su sede.' }`.
- En `firestore.rules`: `tieneExtra` / `tieneExtraDe` hoy atan cada extra a un rol con un ternario. Agrega `todasSedes` → rol `carros` o `equipos`. `extrasPrueba()`: Wilson Muñoz (`carros.wilson.munoz@example.com`) → `['todasSedes']`. Lo puede marcar la Jefe (como `actas`/`compra`), no como `general`.

### 2.6 El campo `sede` en los documentos
- `vehiculos/<id>.sede`: la sede del carro. Solo la cambia la Jefe (no está en la lista `soloCambia` de Transporte ni del Conductor).
- `novedades`, `tanqueos`, `entregas`: al crear se guarda `sede` = la del carro, igual que hoy se copia `conductorCorreo`. La regla de crear lo exige (`nuevo().sede == get(carro).data.sede`; esas reglas ya leen el carro).
- `reservas`: `sede` = la sede de quien pide (al crear, `nuevo().sede == miSede()`; agrégalo a la lista `hasOnly` de la creación). Transporte de una sede aprueba solo las de su sede y asigna un carro **de esa sede** (en la app; en las reglas, si cabe, que el carro asignado tenga la misma sede).
- `equipos/<id>.sede`: la sede donde está el equipo (la escoge el Encargado al registrarlo: por defecto la suya; un encargado sin `todasSedes` solo puede crear en su sede). Solo la Jefe la cambia después (traslado de equipo entre sedes: botón de la Jefe «Cambiar de sede», con una línea en el historial).
- `hojas/<id>.sede` (actas) y `tareasEq/<id>.sede`: la sede de los equipos del acta / de la tarea. Al crear, la regla exige que sea la sede de quien la crea, salvo `todasSedes`/Jefe/Soporte.
- Documentos viejos sin `sede` = Bogotá (en la app usa una función `sedeDe(x)` que devuelve `x.sede` si es válida y si no `'Bogotá'`). En las reglas usa `antes().get('sede', 'Bogotá')`.

### 2.7 Reglas de Firebase (con cuidado: límite de 1000 expresiones)
- Funciones nuevas (nombres sugeridos):
  - `sedeCorreo()`: de la 2.ª parte del correo (ver 2.2).
  - `miSede()`: persona de prueba → `sedeCorreo()`; cuenta propia → `perfil().get('sede', 'Bogotá')`.
  - `todasSedesVeh()`: `nivel('vehiculos') in ['jefe','ver','gerente'] || tieneExtra('todasSedes')`. (Mira qué niveles existen de verdad en `baseDe`.)
  - `todasSedesEq()`: `nivel('equipos') in ['jefe','ver','soporte','gerente'] || tieneExtra('todasSedes')`.
  - `deMiSede()`: `antes().get('sede', 'Bogotá') == miSede()`.
- Lectura de vehículos: hoy `veTodoVeh() || suyoVeh()`. `veTodoVeh()` pasa a exigir además `(todasSedesVeh() || deMiSede())` cuando el nivel es `autoriza`. El Conductor (`reporta`) sigue con `suyoVeh()` (y con la función `veTodosCarros` si la Jefe se la da, limitada también a su sede).
- Lectura de equipos/hojas/tareasEq: `veEquipos() && (todasSedesEq() || deMiSede())`.
- Escrituras: Transporte y Encargado solo cambian documentos de su sede (salvo `todasSedes`). Pon las condiciones baratas primero (como dice el comentario de `equipos` en las reglas).
- **Mide** después de cambiar: corre `npm run reglas` y mira que no salga «Exceeded maximum expressions». La regla más justa es crear una compra del Gerente general (no la toques).
- Agrega pruebas en `pruebas/reglas.mjs`: conductor de Riohacha no lee carros de Bogotá; Transporte de Guamal lee solo Guamal y no puede aprobar una reserva de Riohacha; Wilson lee las 3; Encargado de Riohacha no lee equipos de Bogotá ni crea un equipo en Bogotá; Soporte lee los de todas; la Jefe todo; cuenta propia con `sede: 'Guamal'` y nivel `autoriza` lee solo Guamal.

### 2.8 La app: listas filtradas (las reglas no filtran)
- `app.js` → `escucharTodo()` (cerca de la línea 285): hoy el Conductor se suscribe con `['conductorCorreo', miCorreo]`. Agrega el mismo patrón para quien ve solo su sede: en `vehiculos`, `novedades`, `tanqueos`, `entregas`, `reservas` (si nivel `autoriza` sin `todasSedes`) y en `equipos`, `hojas`, `tareasEq` (si nivel `encargado` sin `todasSedes`): `donde = ['sede', miSede]`.
- `nube.escuchar` acepta un solo `where` de igualdad: alcanza.
- **Ojo**: los documentos viejos sin `sede` no saldrían en una consulta `where('sede','==','Bogotá')`. Por eso **todos** los datos de ejemplo deben llevar `sede` (ver 2.10), y las pantallas que crean documentos deben guardarla siempre.

### 2.9 Pantallas
- Encabezado / tarjeta de la persona: mostrar la sede junto al rol («Conductor · Riohacha»).
- **Vehículos** y **Equipos**, para quien ve las 3 sedes: un filtro «Sede» (Todas / Bogotá / Riohacha / Guamal) y un resumen «Cómo está cada sede» copiado del de bodegas (`inventario.js`, «Cómo está cada bodega», cerca de la línea 741): en Vehículos, carros disponibles / en uso / en taller por sede; en Equipos, en bodega / asignados / en Recibidos / de baja por sede. Quien ve solo su sede no ve el filtro, ve una etiqueta «Solo tu sede: Riohacha».
- Cada carro y cada equipo muestra una pastilla con su sede (como `pillBod` de inventario).
- Lista de conductores para asignar a un carro (`vehiculos.js`, `CONDUCTORES_DEMO` y la función de alrededor de la línea 80): sacarla de `DEMO.PERSONAS` con rol `conductor` **de la misma sede del carro** (más las cuentas propias como hoy). Quita los nombres sueltos de `CONDUCTORES_DEMO` que ya serán personas.
- Pedir carro: la reserva lleva la sede de quien pide; Transporte ve y asigna solo carros de esa sede.
- **Pantalla de entrada (elegir persona de prueba)**, `app.js` `porUnidad()` (línea ~93): agrega arriba un desplegable «Agrupar por: Unidad / Sede». Por sede = 3 grupos (Bogotá, Riohacha, Guamal). En cada tarjeta de persona, una línea corta de **qué ve**: «Ve solo su carro», «Ve los carros de Riohacha», «Ve las 3 sedes», «Ve los equipos de Guamal», «Ve las 3 bodegas». Esto es lo que Jeiler va a mostrar en la reunión.
- Ayuda (botón Help de cada módulo) y `GUIA-DE-LA-APP.md`: una sección corta «Sedes: quién ve qué» con la tabla de 2.4 y la lista de personas para probar.

### 2.10 Personas y datos de ejemplo
Personas nuevas (**inventadas**; el cargo termina en «(ejemplo)» para que en la reunión se vea que no son del organigrama). Unidad nueva `U_SED = 'Sedes regionales (personas de ejemplo)'` (agrégala a `UNIDADES`).
| Rol | Nombre | Sede | Cargo |
|---|---|---|---|
| conductor | Camilo Rojas | Bogotá | Conductor (ejemplo) |
| conductor | Hernán Brito | Riohacha | Conductor (ejemplo) |
| conductor | Rafael Ospino | Riohacha | Conductor (ejemplo) |
| conductor | Yesid Pabón | Guamal | Conductor (ejemplo) |
| conductor | Luis Mendoza | Guamal | Conductor (ejemplo) |
| carros | Ana Fuentes | Riohacha | Auxiliar de transporte (ejemplo) |
| carros | Edwin Castaño | Guamal | Auxiliar de transporte (ejemplo) |
| asistente | Daniela Gómez | Riohacha | Encargada de bodega (ejemplo) |
| asistente | Jhon Ruiz | Guamal | Encargado de bodega (ejemplo) |
| equipos | Kevin Solano | Riohacha | Auxiliar TI (ejemplo) |
| equipos | Mónica Rangel | Guamal | Auxiliar TI (ejemplo) |

Todas con correo `rol.sede.nombre.apellido@example.com` (también Camilo: `conductor.bogota.camilo.rojas@example.com`).
La gente del organigrama sigue igual y es de Bogotá: Oscar Farfán (conductor), Andrés Beltrán (bodega), Fabián Barbosa (equipos, **solo Bogotá**), Ángel Ortiz (soporte, ve todo), Wilson Muñoz (transporte, extra `todasSedes`).

Si cambias correos o agregas personas, revisa **todo lo que usa correos de prueba**: `firestore.rules` (función `cuentas` y `extrasPrueba`), `pruebas/reglas.mjs`, `avisos/worker.js` y `agente/worker.js` si los listan, y `datos-demo.js` (`correoDe(...)`, `CORREO_HERNAN`, `CORREO_RAFAEL`, que hoy son `rafael.ospino@example.com` y deben pasar a los correos nuevos de conductor).

`datos-demo.js` → sube `VERSION` de 26 a **27** y:
- Carros (2 o 3 por sede), todos con `sede`:
  - Bogotá: `ABC 123` (Oscar Farfán), `MNO 345` nuevo (Camilo Rojas).
  - Riohacha: `DEF 456` (Hernán Brito), `JKL 012` (Rafael Ospino), `PQR 678` nuevo (sin conductor, «en taller»).
  - Guamal: `GHI 789` (Yesid Pabón), `STU 901` nuevo (Luis Mendoza).
  Los carros nuevos con un poco de historia (2-3 tanqueos, 1 salida/llegada, 1 novedad) para que cada conductor nuevo vea algo al entrar.
- Todas las novedades, tanqueos, entregas y reservas con `sede` (la de su carro; la reserva, la de quien pide). El historial ya existente se queda, solo con su sede y el correo de conductor correcto (la función `conCorreo` ya copia `conductorCorreo` desde el carro: haz lo mismo con `sede`).
- Reservas: al menos una pedida en Riohacha y una en Guamal para que los auxiliares de transporte tengan qué aprobar.
- Equipos: reparte los equipos que ya hay entre las 3 sedes (más o menos la mitad en Bogotá) y agrega `sede` a actas (`hojas`) y tareas (`tareasEq`) según sus equipos. Que Kevin y Mónica tengan al menos una tarea pendiente y un acta.
- Bodega: agrega algún pedido de material hecho por Daniela o Jhon.
- Todo lo registra el rol que de verdad puede hacerlo (las reglas lo comprueban al sembrar).

---

## 3. Fase 2: revisión rápida, desplegables, Equipos más simple y fotos

### 3.1 Revisión antes de salir (vehiculos.js, `filaRev` y `revisionMarcada`, líneas ~689-700)
- Encima de los 15 puntos, dos botones: **«Todo bien»** (marca los 15 en Bien) y **«Limpiar»** (desmarca todo). Después de «Todo bien» la persona solo cambia a «Mal» los que fallen.
- Que se vea el contador que ya existe («Faltan N de 15») y que se actualice al usar los botones.
- Los 4 críticos siguen arriba y separados; si alguno queda en «Mal», el aviso que ya existe sigue saliendo.
- Mismos botones en la llegada.

### 3.2 Desplegables (filtros que se abren)
- Regla: un grupo de botones (chips) de **5 opciones o más** del mismo tipo pasa a un desplegable: `<details class="filtro-desp"><summary>Tipo: Portátil ▾</summary>…opciones…</details>` (el resumen dice lo que está escogido) o un `<select>` si es una lista simple. **Los grupos de 4 o menos se quedan como chips.** Las pestañas de cada módulo (secciones) se quedan como están.
- Dónde, como mínimo: Equipos (tipo de equipo, estado, sede), Vehículos (carro, período, tipo de registro, sede), Inventario (categoría). Revisa si hay otros grupos largos y aplica la misma regla.
- Estilo según `DESIGN.md` (colores y radios de la app); en `comun.css`. Accesible: se abre con teclado, foco visible, `aria` correcto.

### 3.3 Equipos más simple (ideas de Snipe-IT, el programa libre más usado para inventario de equipos; solo ideas, no copiar código)
- Cada equipo con su **código grande** (la placa/etiqueta), estado con color, **sede** y **quién lo tiene**.
- Estados claros, los mismos de hoy pero con nombres de siempre: «En bodega» (listo para entregar), «Asignado», «En Recibidos» (por revisar / mantenimiento), «De baja».
- En la tarjeta del equipo, dos botones principales según su estado: **«Entregar»** (cuando está en bodega; abre el acta) y **«Recibir»** (cuando está asignado). Lo demás (mantenimiento, backup, baja) va en un menú «Más».
- Arriba de la lista, el resumen por sede de 2.9 y el filtro de sede (para quien ve las 3).
- No cambies los datos que se guardan ni las reglas de las actas (salvo lo de `sede` de la fase 1). Es solo pantalla.

### 3.4 Fotos con la cámara del teléfono (camara.js)
Hoy `Camara.tomar()` abre la cámara dentro de la app (getUserMedia, cuadro de video de máximo 1920×1080) y si no puede usa un campo de archivo (`respaldo`) y sella «No se tomó en la app». Además las fotos de salida/llegada se guardan a **720 px y 100 KB** (`vehiculos.js` línea ~797), y eso también las hace ver mal.

Cambio:
1. **Primera opción = cámara del teléfono**: `<input type="file" accept="image/*" capture="environment">`. Al volver con la foto:
   - leer la fecha de la foto: `file.lastModified` y, si es JPEG, la fecha `DateTimeOriginal` del EXIF (escribe un lector pequeño propio de EXIF, ~50 líneas; **no agregues librerías**);
   - si la foto se tomó hace **menos de 3 minutos** → `origen: 'telefono'` y el sello dice «Tomada con la cámara del teléfono»; si es más vieja (de la galería) → `origen: 'archivo'` y el sello dice «Foto de la galería, no se tomó en el momento» con su fecha;
   - GPS: se pide al abrir (como hoy) y se usa el que haya al volver;
   - dibujar con `createImageBitmap(file, { imageOrientation: 'from-image' })` (que la foto no salga de lado) y reducir al tamaño pedido antes de sellar (las fotos de 12 MP gastan mucha memoria);
   - el sello se dibuja igual que hoy (misma función).
2. **Serie de fotos** (frente, atrás, lados, llantas): el navegador exige un toque por foto. Pantalla guía «Foto 2 de 5: Atrás» con un botón grande «Tomar foto» que abre la cámara del teléfono; muestra las miniaturas ya tomadas y deja repetir una.
3. La cámara de la app se queda como **segunda opción** (botón «Usar la cámara de la app»). Mejórala: pedir `width: { ideal: 4096 }, height: { ideal: 2160 }`, `focusMode: 'continuous'` si el teléfono lo soporta, y usar `ImageCapture.takePhoto()` cuando exista (foto de verdad, no un cuadro del video); si no existe, lo de hoy.
4. **Tamaños** (cuidado: un documento de Firebase no puede pasar de 1 MiB y las reglas limitan cada foto):
   - foto suelta (novedad, tanqueo, factura): lado 1600 px, que el texto `data:` quede por debajo de lo que permite la regla (hoy `< 400000` caracteres) con margen;
   - serie de 5 fotos (salida/llegada): lado 1280 px y cada foto por debajo de **170000 caracteres** (5 × 170000 ≈ 850 KB, cabe en 1 MiB con el resto de campos). Sube el límite de esas 5 fotos en la regla de `entregas` (hoy `< 200000`, sirve) solo si hace falta;
   - comprime bajando la calidad JPEG en pasos (0,85 → 0,5) antes de bajar el tamaño.
5. Reglas: `fotoInfoOk()` acepta `origen in ['camara', 'archivo', 'telefono']`. Donde la app muestra la nota de la foto (`UI.notaFoto`), texto para `telefono`.
6. Actualiza `pruebas/camara.mjs` (ya existe) para el camino nuevo: simula el campo de archivo con una foto reciente y una vieja y comprueba el `origen` y el sello.

---

## 4. Pruebas y entrega (cada fase)
- `npm run lint` sin errores.
- `npm run pruebas` con el navegador del PC: en PowerShell `$env:CHROME = 'C:\Program Files\Google\Chrome\Application\chrome.exe'; npm run pruebas`. Las reglas usan el emulador de Firebase (Java ya está instalado).
- Arregla las pruebas que fallen por el cambio (por ejemplo conteos de personas o de carros), sin quitar lo que prueban.
- Al final, escribe en tu resumen: qué hiciste, qué pruebas pasaron (números) y **qué quedó sin probar**.
- Actualiza `SIGUIENTE.md` (sección «En rama desarrollo») con 4-6 líneas en español simple, incluyendo: «Reglas y app se publican JUNTAS: pegar `firestore.rules` en Firebase antes de pasar a `main`» y «los datos de ejemplo suben a la versión 27».

## 5. No hacer
- No commit, no cambiar de rama, no subir nada. No instalar paquetes ni agregar librerías nuevas.
- No tocar `main`, ni las apps reales (`apps-consulta-previa`), ni el proyecto de Firebase real (nada de `firebase deploy`).
- No poner datos reales: correos `@example.com`, cédulas y teléfonos inventados. Los únicos nombres reales son los del organigrama que ya están.
- No pedir ni escribir claves, tokens ni contraseñas. La única clave en el código es `CLAVE_DEMO` de `personas.js` (ya está).
- No borrar archivos. No cambiar las reglas de Inventario/Compras (están al límite de expresiones).
- Nada del SENA en textos, nombres ni logos.
