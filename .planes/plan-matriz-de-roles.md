# Plan: matriz de roles (cada quien solo lo suyo; solo la Jefe puede todo)

Rama `desarrollo`. Nada a `main` sin el «sí» de Jeiler. Solo datos inventados.
Escrito por el planificador (Opus) el 3-dic-2026. **No se cambia código hasta que Jeiler apruebe o corrija este plan.** Después lo ejecuta Sonnet con `/ejecutar`, fase por fase, parando al final de cada una para mostrar pruebas y capturas.

---

## 0. Lo que pidió Jeiler (en simple)

1. Entrando como **Beltrán** la app deja **autorizar pedidos de carro** y **registrar salidas**. No se puede mezclar.
2. El **Conductor** ve **«Compras»** en Bodega, y en Inicio le sale un módulo con candado que dice que **no tiene permiso**. Lo que no puede usar **no se muestra** (no «mostrar y luego negar»).
3. Pensar qué le toca a **cada rol en cada módulo**, con lógica: **lo mínimo necesario**.
4. Si alguien necesita algo de más o de menos, **lo da o lo quita la Jefe** desde «Personas y permisos».
5. Solo la cuenta de la **Jefe (Carolina Castillo)** puede todo.

---

## 1. Principio de diseño (3 reglas)

1. **Mínimo necesario.** Cada rol tiene solo los módulos y botones de su trabajo. Lo demás no existe para él.
2. **Ocultar y bloquear, las dos cosas.**
   - La **pantalla oculta** lo que la persona no puede usar: pestañas, tarjetas de Inicio, secciones (chips), cifras y botones.
   - Las **reglas de Firebase lo bloquean de verdad**, aunque alguien llame a la base directo.
   - Si algo se ve pero no se puede usar, es un fallo.
3. **Quien aprueba no ejecuta, y nadie aprueba lo suyo.** Ejemplos:
   - Transporte aprueba el carro; la salida la registra el conductor.
   - La Coordinadora autoriza la compra; la hace Compras; la recibe Bodega.
   - **Solo la Jefe** puede hacer cualquier paso (ver la pregunta P1 sobre autorizar compras).

---

## 2. Auditoría: lo que hay hoy

### 2.1 Roles y personas de prueba (`personas.js`)
- **15 roles** con un nivel por módulo (`ROLES`). Las reglas tienen la misma tabla en `baseDe()` (`firestore.rules` línea 92). `pruebas/reglas.mjs` revisa que las dos tablas coincidan.
- El correo de prueba es `rol.nombre@example.com`, y las reglas sacan el rol del correo.
- **Hay tres «Beltrán»:**

| Persona | Rol | Vehículos | Inventario | Reuniones |
|---|---|---|---|---|
| Andrés Beltrán | Bodega (`asistente`) | **`autoriza`** | `bodega` | `informa` |
| Alexander Beltrán (Mensajero) | Colaborador | `no` | `pide` | `ver` |
| Harold Beltrán (Asist. Nómina) | Colaborador | `no` | `pide` | `ver` |

- El que puede autorizar carros y registrar salidas es **Andrés Beltrán**. No tiene permisos extra ni funciones (las personas de prueba no tienen perfil; usan siempre lo de su rol).

### 2.2 Cómo se calculan los permisos
- **Pantalla:**
  - `DEMO.armar()` junta el nivel del rol con lo que la Jefe marcó (solo en cuentas propias).
  - `App.permiso(mod)` da el nivel del módulo.
  - `DEMO.funcionDe(persona, id)` da cada función suelta (`pideCompra`, `veCantidades`, `veTodosCarros`).
  - Cada módulo decide sus secciones y botones por **nivel**: `inventario.js` con `SECCIONES_NIVEL`, `vehiculos.js` con `esAdmin()`, `esConductor()` y `secciones()`.
- **Reglas:**
  - `nivel(m)` da el nivel del rol para personas de prueba, o el del perfil para cuentas propias.
  - `fn(id, porDefecto)` da las funciones sueltas.
  - `tieneExtra()` da los extras (`general`, `compra`, `actas`, `encargada`).
  - La **Jefe de prueba** pasa casi todas las escrituras por `(esPrueba() && esJefe())` (sirve para cargar y reiniciar los datos de ejemplo).
- **Panel «Personas y permisos»** (`gente.js`): solo funciona con la **Jefe con cuenta propia**. Ahí se cambian:
  - el rol y el acceso;
  - el nivel por módulo (`NIVELES`);
  - los extras;
  - las funciones (Como su rol · Sí · No);
  - las plantillas de rol y el historial.

### 2.3 Fallos encontrados (causa, archivo, arreglo)

| # | Qué pasa | Causa (archivo y línea) | Arreglo propuesto |
|---|---|---|---|
| F1 | **Andrés Beltrán (Bodega) aprueba pedidos de carro, registra salidas y llegadas de cualquier carro, asigna conductor, revisa novedades, cambia SOAT y técnico-mecánica, registra tanqueos.** | El rol Bodega tiene `vehiculos: 'autoriza'`: `personas.js:29` y `firestore.rules:99` (`baseDe`). En pantalla, `esAdmin()` (`vehiculos.js:26`) le da todos los botones. | Bodega pasa a **Vehículos: sin acceso**. Si un día hace falta, la Jefe le sube el nivel a esa persona. |
| F2 | **El nivel «autoriza» mezcla aprobar con hacer.** Transporte (o a quien la Jefe le dé «autoriza») aprueba la reserva **y** registra la salida de cualquier carro. | Reglas: `entregas create` deja a `autoriza` sin pedir que el carro sea suyo (`conCarroOk` y `papelesParaSalir`, líneas 330-372, solo limitan a «reporta»). La rama `autoriza` de `vehiculos update` (línea 313) cambia `estado` entre disponible y en uso y `ultimaEntrega` sin salida. Pantalla: botones de salida y llegada con `esAdmin()` en `vehiculos.js` 377-379, 1206-1207, 1266-1267. | **Salida y llegada: solo el conductor asignado a ese carro, o la Jefe.** «Autoriza» queda para aprobar, rechazar, asignar, documentos, mantenimiento, revisar novedades y mandar al taller. Ver la pregunta P2. |
| F3 | **El Conductor ve «Compras» en Bodega.** Dentro dice «No hay compras aquí… toca “Pedir una compra”», pero ese botón no existe para él. | `SECCIONES_NIVEL.pide` siempre trae `compras` (`inventario.js:32`), aunque `pideCompra` sea «no». El texto de la lista vacía está en `inventario.js:671`. | La sección «Compras» sale solo si `funcionDe(persona, 'pideCompra')` es sí, **o** si la persona tiene compras viejas suyas (en ese caso, solo lectura). |
| F4 | **«No tiene permiso para este módulo»** (lo que Jeiler oyó como «este módulo no está permitido»). | En Inicio, la lista de módulos muestra **todos** los módulos, con candado los que no puede usar, y al tocarlo sale el aviso (`app.js:462-468` y `662`). Al Conductor le sale **Equipos** con candado. La prueba `pruebas/prueba.mjs:609-611` exige que exista. **Cómo lo sé:** es el único texto de la app con «no tiene permiso para este módulo». Las pestañas de abajo ya se ocultan (`app.js:311`). | En Inicio se muestran **solo los módulos que puede usar**. La prueba se da vuelta: «el Conductor no ve Equipos en Inicio». |
| F5 | Quien solo pide (Conductor, Colaborador…) ve en Bodega las cifras **«Pedidos por entregar»** y **«Compras en curso»** de toda la empresa, y no puede hacer nada con ellas. | `App.tablero('inventario', …)` en `inventario.js:359-364` las muestra a todos los niveles. | Para «pide», las cifras pasan a ser «Lo que no hay» y «Tus pedidos en espera». |
| F6 | Las **personas de prueba con nivel «pide» leen TODAS las compras y TODOS los pedidos** de material. La pantalla los filtra, pero los datos llegan al teléfono. | Reglas: `veLoSuyo()` tiene `\|\| esPrueba()` (`firestore.rules:148`). En la app, `escucharTodo()` filtra solo a las cuentas propias (`app.js:266`). | Quitar `\|\| esPrueba()`. Quien es «pide» (prueba o cuenta propia) lee solo lo que lleva **su correo**: `pideCorreo == token.email`. La app se suscribe con ese filtro. Las compras y los pedidos de ejemplo llevan `pideCorreo` (hoy no lo traen). |
| F7 | **En Reuniones, Bodega informa qué carros hay.** | `informanEn('carros')` incluye `asistente` (`firestore.rules:68`). También `INFORMAN.carros` (`reuniones.js:53`) y el aviso «Carros autorizados» a Bodega (`reuniones.js:703`). | Carros: informa solo **Transporte**. Bodega sigue informando la comida y la logística (eso sí es de bodega). |
| F8 | **Avisos de carros que le llegan a Bodega.** | `vehiculos.js` líneas 245, 756, 821, 946, 1044 y 1071 mandan avisos a `asistente`. `QUIEN_ENTREGA` (línea 78) pone a Andrés como «quién entrega el carro». Los textos dicen «Transporte, Bodega o la Jefe» (líneas 4, 9, 11, 370, 650, 737, 933, 937, 949, 1030, 1048, 1049). | Quitar `asistente` de esos avisos (`misAvisos` en `app.js:495` ya los filtra por nivel, pero se dejan de crear). `QUIEN_ENTREGA` queda solo con Transporte. Cambiar los textos a «Transporte o la Jefe». |
| F9 | **Las etiquetas engañan a la Jefe cuando da niveles.** | `NIVELES.inventario`: «pide» dice «Pide material y compras» (`personas.js:122`; también el comentario de la línea 40). `NIVELES.vehiculos`: «autoriza» dice «Revisa novedades y documentos» (línea 123) y no dice que también aprueba carros. | «pide»: **«Pide material (ve “Hay” o “No hay”)»**. «autoriza»: **«Transporte: aprueba pedidos de carro, asigna conductor, documentos y novedades»**. «reporta»: **«Conductor: su carro, salidas, llegadas, novedades y tanqueos»**. |
| F10 | **«Lo que me toca» vacío** para quien solo ve: Consulta en Vehículos y Colaborador o Financiero en Reuniones. La Consulta (revisoría) no tiene Resumen ni Reportes de carros. | `vehiculos.js:289` y `reuniones.js:98` ponen «Lo que me toca» a todos. | Quien solo ve («ver») no tiene «Lo que me toca». A Consulta se le dan **Resumen y Reportes** de carros (solo ver, como el Gerente). |
| F11 | El **Gerente** puede pedir material según las reglas, pero la pantalla no le muestra el botón. | `puedePedir()` incluye `gerente` (`firestore.rules:143`); `puedoPedirMaterial()` no (`inventario.js:145`). | Recomiendo que **no** pida material (pide compras, que es lo suyo) y quitar `gerente` de `puedePedir()`. Ver la pregunta P6. |
| F12 | **Bodega con el extra «compra»** puede pedir la compra, registrarla (comprarla) y recibirla él mismo. Solo la autorización la hace otra persona. | `actualizaCompra()`, ramas `autorizado` y `comprado` (`firestore.rules:676-678`). | Agregar «quien registró la compra no la recibe» (guardar `compradaPorCorreo` al comprar y exigir otro correo al recibir; la Jefe puede todo). Es en `actualizaCompra`, no en `creaCompra`, así que no toca la regla más justa. Ver la pregunta P5. |
| F13 | **Todos leen todos los avisos** de la campana (por ejemplo, «Piden un carro» le llega al teléfono de cualquiera que mire la base). | `avisos read: if esDemo()` (`firestore.rules:836`). Ya anotado en `SEGURIDAD.md`. | No entra en este plan (cambiarlo exige filtrar por destinatario). Queda como riesgo. |

**Lo que está bien y no se toca:**
- Conductor en Vehículos (solo su carro, lo exige Firebase).
- «Nadie autoriza lo suyo» en compras y reservas.
- Equipos: Encargado, Soporte y Jefe.
- Personas y permisos solo para la Jefe con cuenta propia.
- Los Workers (`avisos/worker.js` reparte por rol: si la app deja de mandar avisos de carros a `asistente`, no hay que tocarlo ni pegarlo otra vez).

---

## 3. La matriz propuesta

**Roles** (los 15 reales de la app):

| Abreviatura | Rol (persona de prueba) |
|---|---|
| **Jefe** | Jefe (Carolina Castillo) |
| **Ger** | Gerente (Santiago Valencia, Alejandro Giraldo); **GG** = el Gerente general (Oscar Muñoz, extra «general») |
| **CCo** | Coordinador de compras (Mauricio Giraldo) |
| **Com** | Compras (Fredy Torres) |
| **Bod** | Bodega (Andrés Beltrán) |
| **Tra** | Transporte (Wilson Muñoz) |
| **Con** | Conductor (Oscar Farfán) |
| **Enc** | Encargado de equipos (Fabián Barbosa) |
| **Sop** | Soporte (Ángel Ortiz) |
| **Log** | Logística (Elkin Bruno, Julio Flórez) |
| **Pro** | Profesional |
| **Adm** | Administrativo (Paola Martínez, Solanyi Surquira) |
| **Col** | Colaborador |
| **Fin** | Financiero |
| **Cns** | Consulta (Revisor Fiscal, Oficial de Cumplimiento) |

**Marcas:**
- **H** = lo hace (crear, registrar, aprobar…).
- **V** = solo lo ve.
- **S** = solo lo suyo.
- **—** = nada: no se ve.

**En negrita**: lo que cambia frente a hoy.

### 3.1 Qué módulos ve cada rol (las pestañas)

| Módulo | Jefe | Ger | CCo | Com | Bod | Tra | Con | Enc | Sop | Log | Pro | Adm | Col | Fin | Cns |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Equipos | H | V | — | — | — | — | — | H | H | — | — | — | — | — | — |
| Inventario (Bodega) | H | V | H | H | H | S | S | S | S | S | S | S | S | V+S | V |
| Vehículos | H | V | — | — | **—** (hoy H) | H | S | — | — | — | — | — | — | — | V |
| Reuniones | H | V | — | H | H | H | S | — | — | H | S | H | **— (P7)** | **— (P7)** | — |

En Inicio solo aparecen estos módulos. **Ya no hay tarjetas con candado.**

### 3.2 Inventario (Bodega)

| Acción | Jefe | Ger | CCo | Com | Bod | Tra, Con, Enc, Sop, Log, Pro, Adm, Col | Fin | Cns |
|---|---|---|---|---|---|---|---|---|
| Ver artículos **con cantidades** | V | V | V | V | V | — («Hay» o «No hay») | V | V |
| Pedir material (a su nombre) | H | **— (P6)** | H | H | H | H | H | — |
| Ver pedidos de material | V | V | V | V | V | S | V | V |
| Entregar o rechazar pedidos de material | H | — | — | — | H | — | — | — |
| Entradas, salidas, traslados, conteo, crear y editar artículos | H | — | — | — | H | — | — | — |
| Eliminar artículos, «Recalcular Hay/No hay», Panorama | H | — | — | — | — | — | — | — |
| Pedir compra (`pideCompra`) | H | H | H | H | H | **—** | — | — |
| Sección «Compras» | V | V | V | V | V | **— (S solo si tiene compras viejas o la función)** | V | V |
| Autorizar o rechazar compra | **— (P1)** | solo GG | H (hasta el monto) | — | — | — | — | — |
| Registrar la compra (comprar) y la compra sin autorización | H | — | — | H | con extra «compra» | — | — | — |
| Revisar una compra sin autorización | — | solo GG | H | — | — | — | — | — |
| Recibir la compra en bodega | H | — | — | — | H (**no la que él mismo compró**, P5) | — | — | — |
| Proveedores | H | V | V | H | V (H con extra «compra») | — | V | — |
| Movimientos (kárdex) | V | — | V | V | V | — | V | V |
| Resumen | V | V | V | V | V | — | V | V |
| Cifras del tablero de Bodega | todas | las de dirección | las de compras | las de compras | todas | **«Lo que no hay» y «Tus pedidos»** | las de compras | las de consulta |

### 3.3 Vehículos

| Acción | Jefe | Tra | Con | Ger | Cns | Bod |
|---|---|---|---|---|---|---|
| Ver carros, novedades, tanqueos y salidas | todos | todos | S (su carro) | todos | todos | **—** |
| Pedir un carro (reserva) | H | H | H | — | — | **—** |
| Aprobar o rechazar un pedido de carro (nunca el suyo) | H | H | — | — | — | **—** |
| Asignar el conductor de cada carro | H | H | — | — | — | **—** |
| **Registrar salida y llegada** | H | **— (P2)** | H (su carro) | — | — | **—** |
| Viajes de reuniones (salida y llegada) | H | — | H (su viaje) | — | — | — |
| Reportar una novedad con foto | H | H | H (su carro, sin costo) | — | — | **—** |
| Revisar la novedad (costo y nota) | H | H | — | — | — | **—** |
| Registrar un tanqueo | H | H (P3) | H (su carro) | — | — | **—** |
| SOAT, técnico-mecánica, plan de mantenimiento, mandar al taller | H | H | — | — | — | **—** |
| Resumen con pesos y Reportes | V | V | Resumen de su carro sin pesos | V | **V (hoy no lo tiene)** | **—** |
| Excel del historial de un carro | H | H | — | H | **H** | **—** |
| «Lo que me toca» | sí | sí | sí | — | **— (hoy vacío)** | — |

**Lógica del mundo real (lo más razonable, dicho claro):**
- **¿Quién autoriza el uso de un carro?** **Transporte** (Coordinador de transporte) o la Jefe. Nunca quien lo pidió. Si lo pide Transporte, lo aprueba la Jefe.
- **¿Quién registra la salida en portería?** El **conductor del carro** desde su teléfono: hace la revisión antes de salir, toma las 5 fotos y anota el kilometraje. En el campo «Quién entrega el carro» escribe a Transporte (es quien le da las llaves). Así queda la firma de los dos sin que Transporte apruebe y ejecute a la vez.
- Si el conductor no tiene teléfono ese día, la registra la Jefe. O la Jefe le da a alguien la función suelta «Registra salidas de cualquier carro» (ver 4.2).

### 3.4 Equipos (no cambia)

| Acción | Jefe | Enc | Sop | Ger |
|---|---|---|---|---|
| Crear equipo, entregar y recibir con acta, mantenimiento y backup | H | H | — | — |
| Pedir la baja de un equipo | H | H | — | — |
| Aprobar la baja | H (solo el rol Jefe) | — | — | — |
| Verificar (escanear) equipos | H | — | H | — |
| Programar tareas al Encargado (agenda) | H | — | H | — |
| Revisar actas (nadie las suyas) | H | — | con extra «actas» | — |
| Ver resumen, equipos, actas y personas | V | V | V | V |

### 3.5 Reuniones

| Acción | Jefe | Com | Bod | Tra | Con | Log | Pro | Adm | Ger | Col, Fin |
|---|---|---|---|---|---|---|---|---|---|---|
| Crear y confirmar la reunión, repartir tareas, autorizar comida y carros | H | — | — | — | — | — | — | — | — | — |
| Informar comida (refrigerios y almuerzo) | — | H | H | — | — | — | — | — | — | — |
| Informar qué carros hay | — | — | **—** (hoy H) | H | — | — | — | — | — | — |
| Informar logística de bodega | — | — | H | — | — | — | — | — | — | — |
| Confirmar su viaje o devolver el carro | — | — | — | — | H (el suyo) | — | — | — | — | — |
| Alistar la logística | — | — | — | — | — | H | — | — | — | — |
| Confirmar su asistencia | — | — | — | — | — | — | H (la suya) | — | — | — |
| Registrar el acta | — | — | — | — | — | — | — | H | — | — |
| Bandeja de correos | H | — | — | — | — | — | — | con extra «encargada» | — | — |
| Ver próximas y realizadas | V | V | V | V | V | V | V | V | V | **— (P7)** |

### 3.6 Personas y permisos, y ajustes

| Acción | Quién |
|---|---|
| Panel «Personas y permisos»: niveles, extras, funciones, plantillas, invitaciones, códigos | Jefe con cuenta propia (P4) |
| Pausar o devolver el acceso; apagar las personas de prueba | Jefe con cuenta propia |
| Reiniciar los datos de prueba | Jefe de prueba |
| Cambiar el monto del Gerente | Gerente general con cuenta propia |
| Tocar a otra Jefe o a un Gerente | Nadie desde la app (solo la consola de Firebase) |

### 3.7 Los extras y las funciones sueltas que la Jefe puede dar o quitar

- **Extras de hoy** (siguen atados a su rol):
  - «general» (Gerente general; solo desde la consola);
  - «compra» (Bodega también compra);
  - «actas» (Soporte revisa actas);
  - «encargada» (Administrativa: todas las reuniones y la bandeja).
- **Funciones de hoy:**
  - `pideCompra` (pide compras);
  - `veCantidades` (ve cantidades);
  - `veTodosCarros` (ve todos los carros).
- **Niveles por módulo:** la Jefe puede subir o bajar a «Sin acceso», «Solo ver» o un nivel de trabajo. Por ejemplo, darle a Andrés **Vehículos: Autoriza** como reemplazo de Transporte en vacaciones.

---

## 4. Cómo debe funcionar el panel de la Jefe

### 4.1 Cómo se ve (sin cambiar lo que ya funciona)
1. En la ficha de cada persona, **arriba un resumen en una línea**: «Bodega · Inventario: Encargada de bodega · Vehículos: sin acceso · Reuniones: informa». Así la Jefe ve de un golpe qué tiene.
2. **Niveles por módulo** (ya existen): cada opción con el texto nuevo de F9, que dice qué podrá hacer. Al lado, la línea «Podrá: aprobar pedidos de carro, asignar conductor…».
3. **Funciones sueltas** (ya existen, con 3 posiciones: Como su rol · Sí · No): agruparlas por módulo y **mostrar solo las del módulo al que la persona tiene acceso**. A alguien sin Vehículos no se le ofrece «Ve todos los carros».
4. **Aviso antes de dar algo que mezcla funciones**. Por ejemplo, a Bodega darle «Vehículos: Autoriza»: «Esta persona podrá aprobar pedidos de carro además de manejar la bodega. ¿Seguro?». Se guarda igual en el historial.
5. El historial (`auditoriaPermisos`) sigue igual: quién, a quién, antes, después y cuándo.

### 4.2 Funciones sueltas que conviene ofrecer
Pocas, y solo las que cruzan niveles. Cada una cuesta expresiones en las reglas.

| id | Texto | Por defecto | Dónde la miran las reglas | ¿Nueva? |
|---|---|---|---|---|
| `pideCompra` | Puede pedir compras | Jefe, Ger, CCo, Com, Bod | `creaCompra` (ya está) | ya existe |
| `veCantidades` | Ve las cantidades de la bodega | todos menos «pide» | `articulos read` (ya está) | ya existe |
| `veTodosCarros` | Ve todos los carros | todos menos «reporta» | `veTodoVeh` (ya está) | ya existe |
| `registraSalidas` | Registra salidas y llegadas de cualquier carro | solo Jefe (nadie más por defecto) | `entregas create` y la rama de estado de `vehiculos update` | **nueva** (P2) |
| `pideCarro` | Puede pedir un carro | Jefe, Tra, Con | `reservas create` (`pideVeh`) | **nueva, opcional** (P8) |

- **No poner funciones nuevas dentro de `creaCompra`:** le quedan unas 40 expresiones de margen (`SEGURIDAD.md`).
- **Las personas de prueba no tienen perfil:** las funciones y los niveles que marca la Jefe solo valen en cuentas propias (ver P4).

---

## 5. Pasos por fases pequeñas

> **Regla de cada fase:** reglas, app y pruebas van en el mismo commit. Al final de cada fase:
> 1. `npm run lint`;
> 2. `npm run reglas`;
> 3. `CHROME=/usr/bin/google-chrome npm run pruebas`;
> 4. mirar las capturas nuevas (claro, oscuro y 360 px);
> 5. decir qué quedó sin probar.
>
> **La prueba de ataque de cada fase se escribe primero y se ve fallar en local** antes del arreglo.

### Fase 0: medir y anotar (sin cambiar comportamiento)
- 0.1 Medir el margen K de expresiones de `creaCompra`, de `actualizaCompra` y de `entregas create`, con el método de `SEGURIDAD.md`, y anotarlo.
- 0.2 Agregar a `pruebas/` una **tabla de la matriz** (`pruebas/matriz.mjs`, un solo objeto `{rol: {modulo: [secciones], botones: [...]}}`) que usen las pruebas de pantalla y de reglas. Así la matriz de este plan es el «examen» de la app.

### Fase 1: ocultar lo que no se puede usar (solo pantalla; arregla F3, F4, F5, F10)
1. `app.js` `pintarInicio()`: en `modulosLista` solo los módulos con `puedeVer(m.k)`. Se quita la rama del candado y el aviso de `app.js:662` (queda una guarda por si alguien llega por un enlace).
2. `inventario.js`:
   - `secciones()`: para «pide», `compras` solo si `puedoPedirCompra()` o si la persona tiene compras suyas;
   - el tablero para «pide» muestra «Lo que no hay» y «Tus pedidos en espera»;
   - el texto de la lista vacía de Compras no nombra un botón que la persona no tiene.
3. `vehiculos.js` `secciones()`: «ver» (Consulta) sin «Lo que me toca», con Resumen y Reportes (solo ver; sin botones). `reuniones.js` `secciones()`: «ver» sin «Lo que me toca».
4. `personas.js`: textos nuevos de F9 (`NIVELES`, comentario de la línea 40 y `PERMISO_TXT.reporta` y `PERMISO_TXT.autoriza`).

**Pruebas nuevas** (Playwright):
- Conductor: no ve el chip «Compras» ni el texto «Pedir una compra» en Bodega; en Inicio **no hay** tarjeta de Equipos ni ninguna `.modulo.bloqueado`.
- Colaborador: las cifras de Bodega no dicen «Compras en curso».
- Consulta: en Vehículos no hay «Lo que me toca» y sí «Reportes».
- Recorrido por la tabla de 0.2: entrar con **una persona de cada rol** y comprobar pestañas, chips y que no haya botones de trabajo de otro rol.

**Se cambia:** `prueba.mjs:609-611` (hoy espera el candado) pasa a «no hay candados».

**Capturas:** `46-inicio-conductor-sin-candado.png`, `46b-bodega-conductor.png` (y a 360 px).

### Fase 2: Bodega fuera de Vehículos (reglas y app juntas; arregla F1, F7, F8)
1. `personas.js:29` y `firestore.rules:99` (`baseDe`): `asistente` pasa a `vehiculos: 'no'`. `reglas.mjs` comprueba que las dos coincidan.
2. `firestore.rules` `informanEn('carros')`: solo `['carros']`. `reuniones.js:53` `INFORMAN.carros = ['carros']`; quitar el aviso a `asistente` de `reuniones.js:703`.
3. `vehiculos.js`:
   - quitar `asistente` de los avisos (líneas 245, 756, 821, 946, 1044, 1071);
   - `QUIEN_ENTREGA = ['Wilson Muñoz']`;
   - textos «Transporte, Bodega o la Jefe» pasan a «Transporte o la Jefe».
4. `datos-demo.js`:
   - la reserva que pidió Andrés (línea 385) pasa a Wilson Muñoz (Transporte);
   - la que rechazó Andrés (línea 389) la rechaza la Jefe (porque la pidió Transporte);
   - subir `VERSION` a 24.

**Pruebas nuevas:**
- **Reglas (ataque):**
  - Andrés (Bodega de prueba) aprueba una reserva: **no**.
  - Crea una salida: **no**.
  - Lee `vehiculos`: **no**.
  - Revisa una novedad: **no**.
  - Informa en una tarea de carros de una reunión: **no**.
  - Una cuenta propia de Bodega a la que la Jefe le puso `vehiculos: 'autoriza'` aprueba: **sí** (el nivel dinámico funciona).
- **Playwright:** como Andrés no hay pestaña Vehículos ni tarjeta en Inicio; Bodega sí informa la comida de una reunión.

**Se cambian** (hoy las hace Bodega): `prueba.mjs` líneas 1240 (aprueba), 1251 (cancela), 1258 (rechaza), 1272 (revisa novedad) y 2166 (informa carros), más las de avisos 1121, 1138, 1164 y 1191. Las de 1240 a 1272 **pasan a Transporte (Wilson Muñoz)**; las de avisos dejan de esperar `asistente`.

**Capturas:** `47-bodega-sin-vehiculos.png`.

### Fase 3: aprobar no es ejecutar (reglas y app juntas; arregla F2)
1. `firestore.rules`:
   - **`entregas create`:** pasa con el nivel `reporta` (carro suyo, como hoy) o con `esJefe()`, o con la función `registraSalidas` si se aprueba P2. «autoriza» ya no crea salidas ni llegadas.
   - **Rama `autoriza` de `vehiculos update`:**
     - quitar `ultimaEntrega` de `soloCambia`;
     - el estado solo puede pasar entre `disponible` y `en-taller` (nunca a `en-uso` ni salir de `en-uso`);
     - todo lo demás queda igual: asignar, documentos, mantenimiento, km hacia adelante.
2. `vehiculos.js`: los botones «Registrar salida» y «Registrar llegada» salen solo con `(esConductor() && esMiCarro(v)) || esJefe()` (más la función nueva si va). Revisar en las líneas 377-379, 1206-1207, 1266-1267 y en `htmlHacer`.
3. `app.js` `textoAyuda`: el texto de «autoriza» ya no dice «registra salidas».

**Pruebas nuevas:**
- **Reglas (ataque):**
  - Transporte crea una salida: **no**.
  - Transporte pasa un carro a `en-uso` sin salida: **no**.
  - Transporte manda un carro al taller: **sí**.
  - El Conductor registra la salida de su carro: **sí**; de otro carro: **no**.
  - La Jefe registra una salida: **sí**.
- **Playwright:** como Wilson, en una reserva aprobada **no** aparece «Registrar salida»; sí aparece «Aprobar y escoger carro».

**Se cambian** las pruebas donde Transporte o Bodega registraban una salida o una llegada (buscar `data-accion="salida"` y `"llegada"` con persona distinta de Oscar o la Jefe).

**Capturas:** `48-transporte-aprueba-no-saca.png`.

### Fase 4: lo suyo de verdad para quien solo pide (reglas y app juntas; arregla F6, F11)
1. `firestore.rules` `veLoSuyo()`: `nivel('inventario') != 'pide' || antes().get('pideCorreo','') == request.auth.token.email || antes().get('pideUid','') == request.auth.uid` (**sin** `esPrueba()`).
2. `app.js` `escucharTodo()`: si es «pide», suscribirse a `compras` y `solicitudes` filtrado por `pideCorreo == miCorreo`, para pruebas y cuentas propias. Las cuentas propias viejas siguen con `pideUid`: dos suscripciones juntas, como las reservas del Conductor.
3. `inventario.js`: las solicitudes y compras nuevas guardan `pideCorreo` (las compras ya lo guardan). Revisar `solicitudes create` en las reglas: aceptar `pideCorreo` igual al del token.
4. `datos-demo.js`: `pideCorreo` en cada compra y pedido de ejemplo, sacado de `correoPrueba(rol, nombre)`. `VERSION` 24 (junto con la fase 2).
5. F11: quitar `gerente` de `puedePedir()` (si se aprueba P6).

**Pruebas nuevas:**
- **Reglas (ataque):**
  - El Conductor de prueba lista `compras` sin filtro: **no**.
  - Lee un pedido de otra persona: **no**.
  - Lee el suyo: **sí**.
  - El Gerente crea un pedido de material: **no** (si P6).
- **Playwright:** como Oscar Farfán, la lista de pedidos solo trae los suyos y el teléfono no tiene compras ajenas: `S.datos.compras` todas con su correo.

### Fase 5: quien compra no recibe (solo si se aprueba P5; arregla F12)
1. `firestore.rules` `actualizaCompra()`:
   - rama `autorizado → comprado`: exigir `nuevo().compradaPorCorreo == request.auth.token.email`;
   - rama `comprado → recibido`: exigir `antes().get('compradaPorCorreo','') != request.auth.token.email || esJefe()`.
   - Medir K otra vez.
2. `inventario.js`: guardar `compradaPorCorreo` al registrar la compra y ocultar «Recibir» a quien la compró.

**Pruebas nuevas (reglas, ataque):** Bodega con extra «compra» registra una compra y la recibe: **no**. Otra persona de Bodega (cuenta propia) la recibe: **sí**.

### Fase 6: panel de la Jefe (4.1 y 4.2)
1. `gente.js`:
   - resumen de una línea;
   - funciones agrupadas por módulo y escondidas si no tiene el módulo;
   - aviso de «mezcla» antes de guardar.
2. Si se aprueba P2: `registraSalidas` en `personas.js` `FUNCIONES`, en `funcionesOk()` de las reglas y en `entregas create`. Si se aprueba P8: `pideCarro` en `pideVeh()`. Medir K.

**Pruebas nuevas** (`falso-prueba.mjs`, como hoy el panel):
- la Jefe le da `registraSalidas` a una cuenta de Transporte y queda en el historial;
- reglas: esa cuenta crea la salida: **sí**; sin la función: **no**;
- a una persona sin Vehículos no se le ofrecen funciones de Vehículos.

### Fase 7: textos y cierre
- `GUIA-DE-LA-APP.md`:
  - líneas 230, 360, 552, 566, 567, 589, 624 y 683 (Bodega sin Vehículos; Transporte aprueba y no saca; el Conductor saca);
  - sección 8.1 (quien pide no ve Compras);
  - sección 4.4 (panel);
  - una tabla «Quién hace qué» igual a la matriz de la sección 3.
- `SEGURIDAD.md`: qué hacen cumplir ahora las reglas, K antes y después, y los riesgos de la sección 6.
- `SIGUIENTE.md`: **pegar `firestore.rules` y publicar la app juntas**, y que los datos de ejemplo suben a la v24.

---

## 6. Riesgos y qué cambia en los datos de prueba

1. **Reglas y app se publican juntas.** Si se publican las reglas nuevas con la app vieja:
   - Andrés vería «sin permiso» en Vehículos;
   - Transporte vería un botón de salida que falla;
   - el Conductor no cargaría sus pedidos (suscripción sin filtro).
2. **Datos de ejemplo v24:** la primera vez que entre la Jefe de prueba a la demo publicada se borran y se recargan (avisar antes de la presentación). Cambian:
   - la reserva pedida y la rechazada por Andrés pasan a Transporte y a la Jefe;
   - compras y pedidos llevan `pideCorreo`;
   - nada nuevo es dato real.
3. **Muchas pruebas actuales cambian** (las de Bodega en Vehículos y el candado de Inicio). Se dice cuáles en cada commit, y ninguna se borra sin poner la nueva al lado.
4. **Límite de 1000 expresiones:**
   - las fases 3, 5 y 6 tocan reglas que se evalúan seguido; se mide K en cada una;
   - `creaCompra` no se toca;
   - si `registraSalidas` no cabe en `entregas create`, queda solo para la Jefe (sin función).
5. **Sin conductor asignado no sale el carro** (solo con la Jefe). Es a propósito: obliga a asignar primero.
6. **Las reservas que pide Transporte solo las aprueba la Jefe.** Si la Jefe no está, se quedan esperando. Se puede dar «autoriza» a una segunda persona.
7. **Las personas de prueba no reciben niveles ni funciones** desde el panel (P4). En la demo, Andrés **siempre** será Bodega sin Vehículos.
8. **Lo que todavía se lee de más:**
   - todos los avisos de la campana (F13);
   - el Conductor ve todas las reuniones (placas y comunidades de otros viajes).
   - No son datos de plata; quedan anotados.

---

## 7. Preguntas para Jeiler (con mi recomendación)

- **P1. ¿La Jefe también autoriza compras?** Hoy no puede, a propósito (lo dice el encabezado de las reglas): autorizan la Coordinadora y el Gerente general.
  - (a) **Recomendado:** la Jefe hace cualquier paso **menos autorizar compras y aprobar lo suyo**. Es control interno: quien maneja la operación no se autoriza el gasto.
  - (b) La Jefe también autoriza compras (todo, literal).
- **P2. ¿Quién registra la salida y la llegada del carro?**
  - (a) **Recomendado:** solo el conductor de ese carro, o la Jefe. Transporte aprueba, asigna y entrega las llaves. Si hace falta, la Jefe da la función suelta «Registra salidas de cualquier carro» a una persona.
  - (b) Igual que (a), sin la función suelta (menos reglas).
  - (c) Transporte también registra salidas (como hoy, sin separar).
- **P3. ¿Transporte registra tanqueos?**
  - (a) **Recomendado:** sí (muchas veces paga Transporte con la tarjeta de la empresa); el Conductor también, en su carro.
  - (b) Solo el Conductor y la Jefe.
- **P4. Mostrar «la Jefe da y quita permisos» en la presentación** (las personas de prueba no tienen perfil):
  - (a) **Recomendado:** con una **cuenta propia de Jefe** y una cuenta propia de prueba (por ejemplo, una Bodega) para mostrar el cambio en vivo, más capturas de respaldo. La Jefe de prueba sigue sin panel.
  - (b) Que la Jefe de prueba también pueda cambiar a las personas de prueba (un documento por persona que leen las reglas). Gasta lecturas en cada regla y cualquiera con la clave pública podría cambiarlas. No lo recomiendo.
- **P5. ¿Quien registra una compra puede recibirla él mismo?** (solo pasa con Bodega con el extra «compra»)
  - (a) **Recomendado:** no; la recibe otra persona de Bodega o la Jefe (fase 5).
  - (b) Sí, como hoy.
- **P6. ¿El Gerente pide material?**
  - (a) **Recomendado:** no; pide compras. Se alinean las reglas con la pantalla.
  - (b) Sí: se le muestra el botón.
- **P7. ¿Colaborador y Financiero ven Reuniones?** Hoy las ven (solo ver), con comunidades, fechas y lugares.
  - (a) **Recomendado:** no; no es su trabajo (mínimo necesario). La Jefe se lo da a quien lo necesite con «Solo ver».
  - (b) Sí, como hoy.
- **P8. ¿Quién pide un carro?** Hoy: Jefe, Transporte y Conductor. En la vida real lo piden más los profesionales que viajan.
  - (a) **Recomendado:** dejarlo así por ahora y que la Jefe le dé a quien haga falta el nivel «Reporta» o la función «Puede pedir un carro» (fase 6).
  - (b) Darle a Profesional y Logística «pedir carro» desde su rol (más cambios en reglas y pantalla).
- **P9. ¿La Consulta (revisoría) ve Resumen y Reportes de carros con pesos?**
  - (a) **Recomendado:** sí, solo ver (para eso es la revisoría).
  - (b) No.

---
## Respuestas de Jeiler (3-dic-2026)
- P2 (registra la salida): el conductor o la Jefe, más una función que la Jefe puede dar. Transporte aprueba pero no registra.
- P1 (autoriza compras): no la Jefe; las autoriza la Coordinadora de compras.
- P5 (recibir lo que compró): no; compra uno y recibe otro (Bodega).
- P6 (Gerente pide material): **sí** (distinto a lo recomendado). Cambiar en pantalla y dejar las reglas como están.
- P3, P4, P7, P8, P9: opción recomendada (a).

## Por revisar: gastos por carro y por conductor (Resumen, lo ven Gerentes y Jefe)
Jeiler cree que hay un error; falta que diga cuál. Sospechas (`vehiculos.js`, `htmlResumen`, `costosDe`):
- A. «Por conductor» agrupa los carros por su conductor de HOY: si el carro cambió de conductor en el mes, todo su gasto va al nuevo.
- B. A un conductor se le suman los mantenimientos del carro (gasto del carro, no del conductor).
- C. «Costo de novedades del mes» cuenta novedades sin carro; el costo total solo las de un carro, y no tiene tope de fecha final.

### Jeiler: son los 3 puntos, con más peso en el C. Arreglo propuesto (fase extra, en `vehiculos.js` y su prueba)
- C (prioridad): una sola cuenta para todo. El tope del mes va de `mes-01` a fin de mes en `costosDe` (y en Reportes, del periodo elegido). «Costo de novedades» y «Costo total» salen de la misma lista de carros; las novedades sin carro se muestran aparte («sin carro») y no se mezclan. Prueba: la suma de las tarjetas = el total; un registro de otro mes no entra.
- A: agrupar por el conductor que lleva cada registro (novedad, tanqueo), no por el de hoy. Revisar que el tanqueo guarde `conductorCorreo`; si no, guardarlo desde ahora y tratar los viejos como «sin conductor anotado». Prueba: carro que cambia de conductor en el mes reparte bien.
- B: en «Por conductor» solo combustible y novedades; los mantenimientos quedan en la tarjeta del carro («mantenimientos del carro»). Prueba: el subtotal del conductor no incluye mantenimientos.

---
## Avances y decisiones del ejecutor (4-dic-2026)
- Hechas las fases 0 a 7 y la fase extra de gastos (A, B y C). Sin commit ni push (en el árbol de trabajo de `desarrollo`).
- Decisión de datos de ejemplo (v24): la reserva `rs-002` (aprobada por Transporte) la pide ahora la Jefe, no Transporte, para no romper «nadie aprueba lo suyo»; la rechazada `rs-003` (la pidió el Conductor) la rechaza Transporte (el plan decía la Jefe, pero esa no la pidió Transporte).
- P1: no se tocó nada en las reglas (la Jefe ya no autoriza compras); la «función» de la Jefe es el nivel «Coordina las compras» que ya existía.
- P6: el Gerente pide material (solo pantalla); la prueba de reglas es positiva, no de ataque.
- P7: Colaborador y Financiero pasan a Reuniones «sin acceso» (junto con la fase 2).
- Margen K (1000 expresiones): creaCompra 7→7, actualizaCompra 12→12, entregas create 4→6, vehículos (salida del Conductor) 3→7, vehículos (Transporte) 6→8.
- Límite de los gastos por mes: usan la fecha en hora universal (`slice(0,10)`), con diferencia de 5 horas con Colombia en el borde del mes.
