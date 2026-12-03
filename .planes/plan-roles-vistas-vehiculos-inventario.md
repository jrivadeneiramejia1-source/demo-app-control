# Plan: carro asignado, «cada quien ve lo suyo», agrupar por carro, compras solo de dirección, bodega sí/no y permisos finos

Rama `desarrollo`. Nada a `main` sin el «sí» de Jeiler. Solo datos inventados (los nombres y cargos del organigrama ya están autorizados).
Escrito por el planificador (Opus) el 3-dic-2026. Lo ejecuta Sonnet con `/ejecutar`, **fase por fase**, y para al final de cada fase para mostrar las pruebas.

---

## 1. Objetivo (en simple)

1. Cada conductor tiene **un carro asignado**. En Vehículos (Carros, Resumen, Novedades, Tanqueos, Reportes) el conductor **solo ve lo de su carro**. Lo hace cumplir Firebase, no solo la pantalla.
2. Gerentes, Jefe, Transporte y Bodega ven **todos los carros** y pueden **agrupar la vista por carro o por conductor**.
3. Inventario: **solo dirección pide COMPRAS**; los demás piden **MATERIAL**. Quien solo pide ve en Bodega **«Hay» o «No hay»**, sin cantidades. Las cantidades y el Resumen los ven quienes manejan el inventario.
4. **Permisos finos por persona**: la Jefe puede agregar o quitar funciones sueltas («puede pedir compras», «ve cantidades», «ve todos los carros») con interruptores, y cada cambio queda en la auditoría que ya existe.
5. Lo de «código en la app para que se entienda mejor»: queda como **pregunta** (ver la sección 7).

---

## 2. Lo que hay hoy en el código (hallazgos)

### Personas, roles y permisos
- `personas.js`: 15 roles con su nivel por módulo (`ROLES`), 4 permisos extra atados a un rol (`EXTRAS`: `general`, `compra`, `actas`, `encargada`) y 45 personas de prueba (`DE_PRUEBA`). El correo de prueba es `rol.nombre@example.com`, y las reglas sacan el rol de ese correo.
- **Solo hay 1 conductor de prueba: Oscar Farfán.** En los datos aparecen dos conductores más como texto («Rafael Ospino» y «Hernán Brito», en `CONDUCTORES_DEMO` de `vehiculos.js` y en `datos-demo.js`). No son personas que puedan entrar.
- `firestore.rules`:
  - `baseDe(r)` es el nivel de cada rol.
  - `nivel(m)` usa el perfil `usuarios/<uid>.permisos` si es cuenta propia, o el nivel del rol si es persona de prueba.
  - `tieneExtra` y `tieneExtraDe` revisan los extras. Los de las personas de prueba están fijos por correo en `extrasPrueba()`.
  - `permisosOk` define los niveles que la Jefe puede dar.
- `gente.js` (panel «Personas y permisos»):
  - **Solo funciona para la Jefe con cuenta propia.** La Jefe de prueba no lo ve (las reglas solo dejan leer `usuarios` con `esCuentaDe(['jefe'])`).
  - Tiene niveles por módulo, extras (casillas), plantillas de rol (`plantillasRol`) y el historial (`auditoriaPermisos`, que solo se crea y nunca se borra).
  - `instantanea(u)` guarda rol, permisos, extras y acceso.
  - **Lo que falta:** funciones sueltas que no dependan del rol. Hoy cada extra sirve para un solo rol.

### Vehículos
- `vehiculos/<id>` tiene `conductor` (un **nombre**, no un correo). Lo cambian `asignar()` (Transporte, Bodega o la Jefe) y también el Conductor al registrar una salida (la rama «reporta» de las reglas deja cambiar `conductor`).
- `novedades`, `tanqueos` y `entregas` guardan el nombre de quien lo hizo (`reporta`, `por`, `conductor`) y `vehiculoId`. **Ninguno guarda un correo**, así que las reglas no pueden decir «esto es de este conductor».
- `reservas` guarda `pideCorreo`, y en las aprobadas `conductor` (solo el nombre).
- **Lectura hoy:** `allow read: if veVehiculos()` en las 5 colecciones. Cualquiera con nivel en Vehículos lee todo.
- **Pantalla hoy:**
  - El conductor tiene «Lo que me toca, Carros, Novedades, Tanqueos» y ve todos los carros.
  - Resumen y Reportes son solo de Gerente, Jefe, Transporte y Bodega (`secciones()`, `esAdmin()`).
  - `datosReporte()` ya calcula `porCarro` y `porConductor` (por nombre).
  - `misViajes()` deja ver todo a la persona de prueba (`persona().prueba`).
- **Datos de ejemplo** (`datos-demo.js`, `VERSION: 21`):
  - ABC 123 es de Oscar Farfán; los otros 3 carros no tienen conductor.
  - Oscar también figura en salidas del DEF 456, en la reserva aprobada `rs-002` (JKL 012), en novedades del GHI 789 y del DEF 456, en el viaje `ne-019/020` (DEF 456) y en tanqueos de los 4 carros.
- Cada persona se suscribe a **la colección entera** (`app.js` `escucharTodo()`). `nube.escuchar(col, fn, err, donde)` acepta **un solo** `where` de igualdad.

### Inventario
- Niveles: `pide`, `ver`, `finanzas`, `coordina`, `compra`, `bodega`, `gerente`, `jefe`.
- **Pedir compra hoy:**
  - En pantalla, `puedoPedirCompra()` deja a `pide`, `finanzas`, `coordina`, `compra`, `bodega`, `gerente` y `jefe`.
  - En las reglas, `creaCompra()` (rama `pedido`) deja a los mismos.
  - **Bodega** usa «Pedir compra» para reponer lo que se acaba (tarea «pedir», botón «Pedir todo lo bajo»).
- **Pedir material:** `puedePedir()` en las reglas y `puedoPedirMaterial()` en pantalla.
- **Bodega:** `articulos/<id>` lleva `cantidad`, `costo`, `minimo` y `maximo` en el mismo documento.
  - Se lee con `veInventario()`, así que quien solo pide **lee las cantidades**.
  - Las reglas **no pueden ocultar un campo**: si lee el documento, lee todo. Hace falta un documento aparte.
- **Dónde quien pide ve cantidades hoy:**
  - `tarjetaArt` y `htmlTabla` (en `htmlExistencias`);
  - `opsArt` y `opsArtBod` («hay N unidades» en las listas para escoger);
  - la tabla de líneas de una compra («En bodega hay…»);
  - `htmlMios`.
- La cantidad se escribe con `incremento(delta)` dentro de `loteSeguro`/`movimiento()`. El valor final solo se conoce en ese camino.
- Las personas de prueba con nivel «pide» **ven todo** (`veLoSuyo()` tiene `|| esPrueba()`).
- **Límite de 1000 expresiones:** la regla más justa es la de crear una compra del Gerente general (`creaCompra`), con unas 40 expresiones de margen (K = 2, `SEGURIDAD.md`). Hay que medir otra vez después de tocarla.

### Pruebas que ya existen
- `npm run lint`.
- `npm run pruebas`: reglas en el emulador (`pruebas/reglas.mjs`, 284 pruebas, con cuentas propias `cuenta()` y la siembra de los datos de ejemplo), falsos, workers y la app con Playwright (`pruebas/prueba.mjs`, `pruebas/mejoras.mjs`).
- El navegador está en `CHROME=/usr/bin/google-chrome`.
- `reglas.mjs` comprueba que `baseDe` y `ROLES()` coincidan con `personas.js`.

---

## 3. Decisiones de diseño (recomendadas)

**A. Carro asignado, guardado por correo**
- En el carro van dos campos nuevos: `conductorCorreo` (el correo del conductor asignado; vacío si no tiene) y `conductor` (el nombre, que ya existe, solo para mostrar).
- **Por qué el correo:** las reglas lo leen del token (`request.auth.token.email`), igual para personas de prueba y cuentas propias. Las personas de prueba no tienen perfil, así que guardarlo en `usuarios` no serviría para la demo.
- **Un carro por conductor:** lo revisa la app (al asignar, si ese correo ya tenía otro carro, ese otro queda sin conductor en el mismo lote). Las reglas no pueden contar documentos: queda como riesgo conocido.
- `conductor` deja de ser «quién lo lleva ahora». El que manejó cada viaje ya queda en la salida (`entregas.conductor`).

**B. Copiar el correo en cada registro (sin buscar el carro en cada lectura)**
- Al crear una novedad, un tanqueo o una salida/llegada se guarda `conductorCorreo` = el `conductorCorreo` del carro en ese momento. La regla de crear lo exige: `nuevo().conductorCorreo == get(carro).conductorCorreo`.
- `tanqueos` y `entregas` ya leen el carro, así que no cuesta otra lectura. `novedades` suma un `get`.
- Lectura del conductor: `resource.data.conductorCorreo == request.auth.token.email`. Es barato y sirve para las consultas.
- **Efecto:** si el carro cambia de conductor, el nuevo ve lo que pase de ahí en adelante, no la historia vieja. A Transporte y a la Jefe no les cambia nada.

**C. La restricción va por NIVEL, no por rol**
- Quien tiene `vehiculos == 'reporta'` (Conductor, o a quien la Jefe le dé ese nivel) ve solo lo suyo.
- `autoriza`, `jefe`, `ver` y `gerente` ven todo.
- **Se aplica también a las personas de prueba** (si no, la demo lo ocultaría solo en pantalla). Ver pregunta P3.

**D. Consultas filtradas (las reglas no filtran)**
- El conductor se suscribe con `where('conductorCorreo', '==', miCorreo)` en `vehiculos`, `novedades`, `tanqueos` y `entregas`.
- **Reservas:** dos suscripciones que la app junta en una lista: `pideCorreo == yo` y `conductorCorreo == yo`. Es el mismo patrón que ya existe y no hace falta `or()` del SDK.
- Si las reglas nuevas se publican con la app vieja, la suscripción sin filtro **falla** y el módulo dice «sin permiso». Por eso reglas y app se publican juntas.

**E. Agrupar: «Por carro (placa)» y «Por conductor»**
- Carro y placa son lo mismo (1 placa = 1 carro), así que quedan **dos** opciones, más «Todo junto».
- **Por defecto «Por carro»:** los costos, los km, los tanqueos y los papeles son del carro, y el conductor puede cambiar.
- «Por conductor» sirve para ver quién reporta, quién sale y quién tanquea. Agrupa por `conductorCorreo` (o por el nombre en los registros viejos) y muestra el nombre.
- La opción se recuerda en el teléfono (`localStorage`, con try/catch).

**F. Bodega «sí/no»: documento aparte `disponibilidad/<artId>`**
- Lleva `{ nombre, categoria, unidad, bodega, codigo, hay: true|false }`. **No lleva cantidad, costo, mínimo ni máximo.**
- La escribe Bodega o la Jefe **en el mismo lote** que cambia el artículo. La regla exige `hay == (getAfter(articulo).cantidad > 0)`.
- `articulos` deja de leerse con nivel «pide» (salvo la función fina «ve cantidades», ver G).
- **Riesgo, igual que con la auditoría:** la regla no obliga a que el lote del artículo traiga la disponibilidad. Si alguien llama a la API directo, puede quedar desfasada. Se mitiga con un botón de la Jefe «Recalcular disponibilidad» que la rehace entera.

**G. Permisos finos = un catálogo pequeño de «funciones» por persona**
- En el perfil va `usuarios/<uid>.funciones = { pideCompra?: bool, veCantidades?: bool, veTodosCarros?: bool }`.
- Si una función no está marcada, vale lo del nivel o el rol. Con `true` se agrega; con `false` se quita.
- **Por qué no roles 100 % dinámicos:** se pasarían de las 1000 expresiones (ya se descartó en `SEGURIDAD.md`). Tres funciones cubren lo pedido y dejan crecer el catálogo después.
- Los extras de hoy (`compra`, `actas`, `encargada`) **se quedan como están**. Solo se muestran juntos en la misma lista de interruptores.
- Las personas de prueba usan siempre lo de su rol: el panel es de cuentas propias (ver P7).

---

## 4. Pasos por fases (orden seguro)

> **Regla para toda fase:** reglas y app van juntas en el mismo commit. Al final de cada fase:
> 1. `npm run lint`;
> 2. `npm run reglas`;
> 3. `CHROME=/usr/bin/google-chrome npm run pruebas`;
> 4. mirar las capturas nuevas (claro, oscuro y 360 px);
> 5. anotar en `SIGUIENTE.md` y `SEGURIDAD.md` lo que quedó sin probar.
>
> Si una fase sube la versión de los datos de ejemplo, avisar que la primera vez que entre la Jefe de prueba se recargan.

### Fase 0: medir antes de tocar (sin commit de pruebas en rojo)
0.1 Medir el margen de expresiones de `creaCompra` y de `articulos update` con el relleno de siempre (K). Anotar K antes en `SEGURIDAD.md` al final.

0.2 En cada fase, la prueba de ataque nueva se escribe primero y **se ve fallar en local** antes del arreglo. Se sube al repo solo cuando ya pasa. `npm run pruebas` va encadenado con `&&`: una prueba en rojo en el repo frena todo lo demás. Las pruebas de ataque de cada fase:
- conductor con cuenta propia lee una novedad de otro carro (fase 2);
- «pide» lee `articulos` o crea una compra (fase 4).

- **Cómo comprobarlo:** `npm run reglas` sigue con las 284 en verde, y K queda anotado.

### Fase 1: dato nuevo «carro asignado» (sin restringir todavía)
1.1 `datos-demo.js`:
- Subir `VERSION` a 22.
- Agregar `conductorCorreo` a los 4 carros:
  - ABC 123: Oscar Farfán (`conductor.oscar.farfan@example.com`);
  - JKL 012: Rafael Ospino;
  - DEF 456: Hernán Brito;
  - GHI 789 (en taller): sin conductor.
- Los correos de Rafael y Hernán son inventados (`@example.com`) y **no** se vuelven personas que puedan entrar (ver P4).
- Agregar `conductorCorreo` a cada novedad, tanqueo y entrega de ejemplo, copiado del carro.
- Repartir los registros para que tengan sentido. **Mejor mover el carro que mover a la persona:** Oscar es el único conductor que entra, y `pruebas/prueba.mjs` (más o menos de la línea 1038 a la 1200) lo usa para salir en el JKL 012 (`rs-002`, `ne-025`) y para aprobar `rs-001`.
- **Antes de tocar los datos:** buscar en `pruebas/prueba.mjs` y `pruebas/mejoras.mjs` las palabras `Oscar`, `rs-00`, `JKL`, `DEF`, `en-00`, `no-00` y `ne-0`. Armar la tabla final según lo que esas pruebas necesitan, y anotarla en el commit. Propuesta inicial:

| Registro | Antes | Después |
|---|---|---|
| `en-003` (ABC 123, salida de ayer) | sin llegada | agregar su llegada, así el ABC 123 queda «disponible» hoy |
| `rs-002` (aprobada para hoy) | JKL 012 con Oscar | ABC 123 con Oscar (sigue teniendo un viaje hoy, en su carro) |
| `ne-001`/`ne-002`/`ne-025` (re-001) | Oscar en ABC 123, Rafael en JKL 012 | igual; el viaje del JKL 012 lo confirma Rafael, no Oscar |
| `en-001`, `en-002` (DEF 456) | Oscar | Hernán |
| `ne-019`/`ne-020` (DEF 456) | Oscar | Hernán |
| `no-002` (GHI 789) y `no-003` (DEF 456) | reporta Oscar | Transporte o Hernán |
| tanqueos | `por` Oscar en los 4 carros | `por` = el conductor de cada carro o Transporte |

- Las pruebas de Playwright que hoy esperan «el Conductor ve sus 2 viajes», «la reserva de hoy en el JKL 012», «Rendimiento 26,4 km por galón» o «17 tanqueos» se ajustan **en el mismo commit**, y se dice cuáles cambiaron y por qué.

1.2 `firestore.rules`:
- `vehiculos`: la rama «autoriza» y la Jefe pueden cambiar `conductorCorreo` (texto vacío o con forma de correo, de hasta 120 letras). **`conductor` y `conductorCorreo` cambian juntos o ninguno**, así no se separan. La rama «reporta» **no** puede tocar `conductor` ni `conductorCorreo`, y solo vale si `antes().get('conductorCorreo','') == request.auth.token.email`. Esto cierra un hueco de hoy.
- `novedades`, `tanqueos` y `entregas` (crear): sumar `conductorCorreo` a `hasOnly` y exigir que sea igual al del carro (`get(rutaVeh(...)).data.get('conductorCorreo','')`).
- Si el que crea tiene nivel «reporta», además el carro tiene que ser suyo.
- `reservas` (aprobar): sumar `conductorCorreo` a `soloCambia`, igual al del carro escogido.

1.3 `vehiculos.js`:
- `asignar(v)` escoge de una lista de conductores con correo (personas de prueba conductoras + conductores de los datos + cuentas con rol conductor que vea la Jefe) y guarda `conductor` y `conductorCorreo`.
- Si ese correo ya tenía otro carro, ese carro queda sin conductor **en el mismo lote**, con su línea de historial.
- `novedad()`, `tanqueo()` y `entrega()` copian `conductorCorreo` del carro.
- **Solo `asignar()` cambia el conductor del carro.** Hoy `entrega()` (línea ~962: `conductor: salida ? cond : ''`), `revisar()` al mandar al taller (~737) y `estado()` (~826) escriben `conductor` en el carro: se quita de los tres. Quién manejó cada viaje queda en `entregas.conductor`. «Quién lo ha tenido» y el historial siguen saliendo de las entregas.
- `aprobarCarro()` pone por defecto el conductor asignado del carro.
- La tarjeta del carro dice «Asignado a …».

1.4 `reuniones.js`: al autorizar carros, el conductor de cada camioneta sale por defecto del carro escogido (`conductorCorreo`), y el viaje (`necesidades`) lleva `responsableCorreo` = ese correo.

1.5 `pruebas/reglas.mjs`:
- Asignar con Transporte: sí.
- Asignar con el Conductor: no.
- El Conductor cambia `conductorCorreo` en su salida: no.
- Una novedad con un `conductorCorreo` que no es el del carro: no.
- La siembra de la v22 con la Jefe de prueba: sí.

- **Cómo comprobarlo:** las pruebas de reglas pasan. Con Playwright, como Transporte, asignar el DEF 456 a Oscar deja el ABC 123 sin conductor. Capturas: `40-asignar-conductor.png`.

### Fase 2: el conductor solo ve lo suyo (reglas y pantalla juntas)
2.1 `firestore.rules`: agregar `function veTodoVeh() { return veVehiculos() && nivel('vehiculos') != 'reporta'; }` (más la función fina de la fase 5) y cambiar la lectura:
- `vehiculos`: `veTodoVeh() || (veVehiculos() && resource.data.get('conductorCorreo','') == request.auth.token.email)`.
- `novedades`, `tanqueos` y `entregas`: lo mismo, con `resource.data.conductorCorreo`.
- `reservas`: `veTodoVeh() || (veVehiculos() && (resource.data.get('pideCorreo','') == email || resource.data.get('conductorCorreo','') == email))`.

2.2 `nube.js` y `app.js`:
- `escuchar` acepta una lista de condiciones o se llama dos veces.
- En `escucharTodo()`, si el nivel es «reporta», se suscribe con el filtro `conductorCorreo == miCorreo` y, para reservas, con dos suscripciones juntas (`reservasPide` y `reservasCond`, que se unen en `S.datos.reservas`).
- Si el conductor no tiene carro, las listas quedan vacías y se dice «Todavía no tienes un carro asignado. Pídeselo a Transporte».

2.3 `vehiculos.js`:
- Las secciones del conductor pasan a «Lo que me toca, Mi carro, Novedades, Tanqueos, Resumen» (ver P2 sobre Reportes).
- «Mi carro» es la hoja de vida de su carro directamente.
- El Resumen del conductor muestra su carro: km del mes, tanqueos, rendimiento, papeles y mantenimientos (sin costos si así se decide, ver P2).
- Quitar los atajos `persona().prueba` de `misViajes()` y `verReservada()`: ahora se compara por correo.

2.4 `app.js` (Inicio): las cifras de Vehículos salen de lo que llegó, así que se ajustan solas. Revisar que el texto diga «tu carro».

2.5 Pruebas:
- **Reglas:** un conductor (cuenta propia y persona de prueba) lee lo suyo: sí. Lee lo de otro carro: no. Hace una consulta sin filtro: no. Transporte y el Gerente leen todo: sí.
- **Playwright:** como Oscar se ve solo el ABC 123 y sus novedades y tanqueos. Como el Gerente se ven los 4 carros.
- Capturas: `41-conductor-mi-carro.png`, `41b-conductor-360px.png`.

### Fase 3: agrupar por carro o por conductor (dirección, Transporte y Bodega)
3.1 `vehiculos.js`:
- Un control de chips «Ver: Todo junto · Por carro · Por conductor» arriba de Carros, Novedades, Tanqueos, Resumen y Reportes, para quien ve todo (no para el conductor).
- Se guarda en `localStorage` (`veh.agrupar`, con try/catch). Por defecto «Por carro».
- Cada grupo tiene un encabezado (placa amarilla o nombre), su cuenta y el subtotal (costo o galones). Se puede plegar.
- Reusar `datosReporte().porCarro/porConductor`, cambiando la clave del conductor al correo, con el nombre como etiqueta.

3.2 Excel de Reportes: la hoja «Por conductor» se agrupa por correo y muestra el nombre.

3.3 Seguir `DESIGN.md`: chips de 40 px, sin símbolos sueltos, entrada escalonada y «reducir movimiento».

- **Cómo comprobarlo:** Playwright cambia de grupo en cada sección, recarga y lo recuerda. Capturas: `42-agrupar-carro.png`, `42b-agrupar-conductor.png` y oscuro.

### Fase 4: inventario, compras solo de dirección y bodega «sí/no»
4.1 `firestore.rules`, compras:
- En `creaCompra()`, rama `pedido`, la lista de niveles queda en `['jefe', 'gerente', 'bodega', 'compra', 'coordina']` (lo que diga P5), más la función fina `pideCompra` (fase 5).
- **Medir K otra vez** (fase 0.2). Si baja de 2, simplificar antes de seguir.

4.2 `inventario.js`:
- `puedoPedirCompra()` usa la misma lista.
- A quien no puede pedir compras se le quita «Pedir compra» en todos lados, y en «Lo mío» queda solo «Pedir material».
- Las compras viejas que ya pidió esa persona se siguen viendo (solo lectura).

4.3 `firestore.rules`, disponibilidad:
- Nuevo `match /disponibilidad/{id}`.
- **Leer:** `veInventario()`.
- **Escribir:** `(esPrueba() && esJefe())` o `esBodega()`, con `keys().hasOnly([...])`, `hay is bool` y `hay == (getAfter(rutaArt(id)).data.cantidad > 0)`.
- **Borrar:** `esJefe()`.

4.4 `firestore.rules`, artículos y movimientos:
- `articulos` read: `veInventario() && (nivel('inventario') != 'pide' || veCantidades())`, **sin** la excepción de personas de prueba.
- `movimientos` sigue igual (ya excluye «pide»).

4.5 `inventario.js` y `nube.js`:
- Cada vez que se mueve una cantidad (`movimiento()`, `loteSeguro`, crear y copiar artículo, recibir compra, Excel, traslado), se agrega al mismo lote `['set', 'disponibilidad', artId, {...}]`, con `hay` calculado con la cantidad final que ya se revisa en `loteSeguro`.
- **Al borrar un artículo se BORRA** `disponibilidad/<id>` (no se hace `set`: `getAfter` de un artículo borrado da nulo y la regla negaría la escritura).
- Sumar `disponibilidad` a `nube.COLECCIONES` (siembra) y a `escucharTodo()`: quien es «pide» se suscribe a `disponibilidad` en vez de `articulos`.
- Si es «pide»:
  - `articulos()` devuelve los documentos de disponibilidad;
  - `tarjetaArt` muestra la píldora «Hay» (verde) o «No hay» (rojo), sin barra ni número;
  - no hay vista de tabla;
  - `opsArt` y `opsArtBod` dicen «(hay)» o «(no hay)»;
  - la tabla de líneas de compra no dice «En bodega hay N»;
  - el tablero no cuenta «bajo del mínimo».
- Botón de la Jefe «Recalcular disponibilidad» (rehace los documentos desde `articulos`).

4.6 `datos-demo.js`: generar `disponibilidad` para cada artículo de ejemplo. `VERSION` 23 (o 22 si va junto con la fase 1).

4.7 Resumen de inventario: queda solo para los niveles que no son «pide» (ya es así en `SECCIONES_NIVEL`). Revisar que «pide» no vea montos.

4.8 Pruebas:
- **Reglas:**
  - «pide» lee `articulos`: no. Lee `disponibilidad`: sí.
  - «pide» crea una compra: no. Crea un pedido de material: sí.
  - Bodega cambia la cantidad a 0 con `hay: true`: no. Con `hay: false`: sí.
  - La Jefe de prueba siembra la v23.
  - Las pruebas de cuentas propias del Gerente general siguen pasando (límite de expresiones).
- **Playwright:** como Colaborador, Bodega dice «Hay» o «No hay» y no aparece ningún número de cantidad (buscar el texto). Como Bodega se ven las cantidades.
- Capturas: `43-bodega-si-no.png`, `43b-bodega-si-no-360px.png`, `44-lo-mio-solo-material.png`.

### Fase 5: permisos finos por persona (interruptores y auditoría)
5.1 `personas.js`: nuevo catálogo `FUNCIONES`, con el texto, la explicación y el valor por defecto de cada una:

| id | Texto | Por defecto |
|---|---|---|
| `pideCompra` | Puede pedir compras | sí para jefe, gerente, bodega, compra y coordina |
| `veCantidades` | Ve las cantidades de la bodega | no para «pide» |
| `veTodosCarros` | Ve todos los carros | no para «reporta» |

También una función `funcionDe(persona, id)`.

5.2 `firestore.rules`:
- `function fn(id, porDefecto) { return correoDePrueba() ? porDefecto : perfil().get('funciones', {}).get(id, porDefecto); }`.
- Usarla en `creaCompra` (`pideCompra`), en `articulos` read (`veCantidades`) y en `veTodoVeh()` (`veTodosCarros`).
- **Ojo:** dentro de `creaCompra` se usan `p` y `r` ya calculados, para no gastar expresiones.
- `funcionesOk(f)`: es un mapa, sus claves son solo esas 3 y los valores son `bool`.
- `usuarios` update: sumar `'funciones'` a `soloCambia` y exigir `funcionesOk`.
- `plantillasRol`: sumar `funciones` (opcional; ver P8).
- `invitaciones`: no por ahora.
- **Medir K otra vez.**

5.3 `gente.js`:
- En la ficha de cada persona, una lista «Funciones» con interruptores de 3 posiciones (segmentos de 40 px): «Como su rol (sí/no)» · «Sí» · «No».
- Al lado va una línea que dice qué cambia en simple («Podrá pedir compras; las autoriza la Coordinadora»).
- Los extras de siempre quedan en la misma lista.
- Al guardar se usa `cambiarPerfil()`. `instantanea()` suma `funciones`, así el historial muestra antes y después.
- Botón «Historial de esta persona» (filtra `auditoriaPermisos` por `aQuien`).
- Avisar antes de quitar algo («Ya no podrá pedir compras»).

5.4 Pantalla: `inventario.js` y `vehiculos.js` leen la función con `DEMO.funcionDe(persona, id)` en vez de mirar solo el nivel.

5.5 Pruebas:
- **Reglas:**
  - Un Colaborador con `pideCompra: true` crea una compra: sí.
  - Bodega con `pideCompra: false`: no.
  - Un Conductor con `veTodosCarros: true` lee otro carro: sí.
  - `funciones` con una clave inventada: no.
  - El Conductor se pone funciones a sí mismo: no (solo la Jefe, y nunca a sí misma).
- **Playwright** (con el Firebase falso de `falso-prueba.mjs`, que es donde se prueba el panel con cuenta propia): marcar «Sí» crea la línea en el historial.
- Capturas: `45-funciones-persona.png`, `45b-historial-persona.png`.

### Fase 6: textos, guía y cierre
6.1 `GUIA-DE-LA-APP.md`:
- secciones 8.1, 8.3, 8.4, 10.1, 10.2 y 4.4 (carro asignado, «Hay» o «No hay», quién pide compras, funciones);
- glosario: «carro asignado», «disponibilidad», «función».

6.2 `SEGURIDAD.md`, quinta revisión:
- qué hacen cumplir ahora las reglas;
- los riesgos de la sección 5;
- K antes y después.

6.3 `SIGUIENTE.md`: anotar que hay que pegar `firestore.rules` y publicar la app **juntas**.

6.4 Lo de la pregunta P9 (ayudas dentro de la app), si Jeiler lo aprueba.

---

## 5. Riesgos

1. **Reglas nuevas con la app vieja (o al revés):**
   - Con las reglas nuevas y la app vieja, el conductor y quien pide ven «sin permiso» en Vehículos y Bodega, y no se pueden crear novedades ni tanqueos sin `conductorCorreo`.
   - Con la app nueva y las reglas viejas, falla `disponibilidad`.
   - Por eso se publican siempre juntas y se entra una vez con cada nivel.
2. **Recarga de los datos de ejemplo** (v22/v23): la primera vez que entre la Jefe de prueba a la demo publicada se borran y recargan (avisar antes de la presentación).
3. **Límite de 1000 expresiones:** `creaCompra` tiene poco margen. La función fina `pideCompra` suma expresiones. Hay que medir K en las fases 4 y 5. Si no alcanza, `pideCompra` se deja solo para cuentas propias, en una rama aparte al final.
4. **Disponibilidad desfasada:** la regla no obliga a que el lote del artículo la traiga. Queda el botón «Recalcular» de la Jefe y una prueba que avisa si la app la olvida en algún camino (recibir compra, Excel, traslado, borrar).
5. **Un carro por conductor solo lo cuida la app.** Dos personas asignando a la vez podrían dejar a alguien con dos carros. Es poco probable; se ve en la lista.
6. **Lo que el conductor aún ve de otros carros:**
   - en Reuniones (`necesidades`) se ven las placas y conductores de los viajes;
   - los avisos de la campana (`avisos`) los leen todos (pendiente de cerrarlo por destinatario, ya anotado en `SEGURIDAD.md`).
   - No son datos de costos, pero conviene saberlo.
7. **Historia vieja al cambiar de conductor:** el nuevo no ve lo de antes (decisión B). Si se quiere que vea toda la historia del carro, hay que cambiar a una regla con `get()` del carro por cada documento, que es más cara y hay que probar en el emulador.
8. **Personas de prueba:** como hay un solo conductor que entra, la demo no puede mostrar a «otro conductor que no ve». Se prueba con cuentas propias en `reglas.mjs` y el Gerente ve a Rafael y Hernán solo como nombres.
9. **El panel de permisos finos no se puede mostrar con la Jefe de prueba** (solo con cuenta propia). En la presentación habría que entrar con una cuenta propia de Jefe o con capturas (ver P7).
10. **Datos viejos sin `conductorCorreo`:** en la app real (después), los registros viejos los vería solo dirección hasta asignar y migrar. En la demo se recargan.

---

## 6. Qué queda sin probar aunque todo pase
- Las reglas con el Firebase real (solo emulador).
- Dos personas asignando el mismo conductor a la vez.
- La disponibilidad con cientos de artículos reales.
- Los interruptores del panel con una cuenta propia en el Firebase real.
- El conductor sin señal (las suscripciones filtradas y la caché en disco).

---

## 7. Preguntas para Jeiler (con mi recomendación)

- **P1. Viajes en otro carro.** Si una reunión o una reserva necesita un carro que no es el suyo:
  - (a) **Recomendado:** el conductor solo sale en su carro; al escoger el carro, la app pone sola a su conductor.
  - (b) Transporte le cambia el carro asignado para ese viaje.
  - (c) Puede leer y sacar también el carro del viaje (más reglas, más caro).
- **P2. Resumen y Reportes del conductor:**
  - (a) **Recomendado:** Resumen de su carro (km, tanqueos, rendimiento y papeles) **sin costos en pesos**, y sin Reportes.
  - (b) Resumen y Reportes con costos de su carro.
  - (c) Nada de eso.
- **P3. ¿La restricción también para las personas de prueba?**
  - (a) **Recomendado:** sí, así la demo lo hace cumplir de verdad.
  - (b) No, solo cuentas propias.
- **P4. Conductores en la demo** (hoy solo Oscar Farfán entra):
  - (a) **Recomendado:** Rafael Ospino y Hernán Brito (inventados) quedan solo como nombres en los carros, sin poder entrar.
  - (b) Agregarlos como personas de prueba que entran, marcadas «inventado» (no son del organigrama).
- **P5. ¿Quién pide COMPRAS?** Hoy Bodega las usa para reponer.
  - (a) **Recomendado:** Jefe, Gerentes, Bodega, Compras y Coordinadora de compras.
  - (b) Solo Jefe y Gerentes (Bodega tendría que pedirle a la Jefe).
  - (c) Otra lista.
- **P6. ¿Quién ve cantidades y el resumen de bodega?** Y «jefes», ¿es solo el rol Jefe (Carolina) o también líderes y coordinadores?
  - (a) **Recomendado:** todos los que manejan inventario (Jefe, Gerentes, Bodega, Compras, Coordinadora, Financiero y Consulta); solo los de «pide material» ven «Hay» o «No hay». «Jefes» = el rol Jefe. A un líder se le da la función «ve cantidades».
  - (b) Literal: solo el rol Jefe y los Gerentes.
- **P7. Mostrar los permisos finos en la presentación:**
  - (a) **Recomendado:** con una cuenta propia de Jefe (se crea con el código de la consola) y capturas de respaldo.
  - (b) Que la Jefe de prueba también pueda (gasta expresiones y abre la demo pública: no lo recomiendo).
- **P8. ¿Las plantillas de rol también llevan funciones?**
  - (a) **Recomendado:** sí, en la misma fase 5.
  - (b) Después.
- **P10. ¿Quién asigna el carro con cuentas propias?** Transporte no puede ver la lista de personas (`usuarios` solo lo lee la Jefe).
  - (a) **Recomendado:** la Jefe, en «Personas y permisos» (ve a todos los conductores con su correo); Transporte solo cambia entre conductores que ya tienen carro.
  - (b) Una lista aparte `conductores/<correo>` que la Jefe mantiene y Transporte puede leer.
  - En la demo con personas de prueba no hace falta: la lista sale de `personas.js` y de los datos.
- **P9. «Que te ques código en la app, para que se entienda mejor todas las funciones dentro de la app»** (creo que es un error de dictado):
  - (a) **Recomendado:** ayudas dentro de la app, con un botón «Ayuda» (con ícono) en cada sección que explica en 2 o 3 frases qué hace, quién lo ve y por qué (por ejemplo, «Solo ves tu carro porque eres conductor»).
  - (b) Más comentarios en el código, para quien programa.
  - (c) Una pantalla «Cómo funciona» con la guía resumida.
  - (d) Otra cosa: dímela con otras palabras.

---

### Respuestas de Jeiler (anotadas por el ejecutor el 3-dic-2026; son órdenes)
- **P1, P3, P4, P7, P8, P10:** quedan con la opción recomendada del plan.
- **P2:** opción (a). El Conductor tiene Resumen de su carro (km, tanqueos, rendimiento, papeles) sin costos en pesos y sin Reportes.
- **P5:** opción (a). Piden COMPRA: Jefe, Gerentes, Bodega, Compras y Coordinadora de compras. Los demás solo piden MATERIAL.
- **P6:** opción (a). Ven cantidades y el resumen de bodega: Jefe, Gerentes, Bodega, Compras, Coordinadora, Financiero y Consulta. Quien solo «pide material» ve «Hay» o «No hay» sin cantidades (lista aparte sin cantidades). A un líder se le puede dar la función «ve cantidades».
- **P9:** opción (a). Botón «Ayuda» (Help) con ícono en cada sección, de 2 o 3 frases: qué hace, quién lo ve y por qué (ejemplo: «Solo ves tu carro porque eres conductor»).

