# Investigación: 7 términos para la app «Control»

Para: Jeiler. Fecha: 3 de diciembre de 2026. Revisé el repo `demo-app-control` (rama `desarrollo`) **solo leyendo, sin cambiar nada**, y consulté documentación oficial en internet.

**Cómo leer las marcas:**
- **«confirmado»**: lo leí en la página oficial que cito.
- **«estimado»**: es un cálculo o una opinión mía.
- **«por confirmar»**: no lo pude verificar en una fuente oficial.
- **«por validar con jurídica»**: es un tema legal. **No soy abogado**, así que el área jurídica de la empresa debe revisarlo.

**Antes de empezar: cuatro cosas del encargo que corregí después de leer el código.**
1. Los roles fijos son **15**, no 14. Están en `personas.js` (ROLES), en `firestore.rules` línea 37 (`ROLES()`) y en `avisos/worker.js` línea 32.
2. Los roles se repiten en **más de 3 sitios**:
   - en las reglas, además de `ROLES()`, la cadena `baseDe()` (líneas 92-109), `extrasPrueba` y el mapa de extras por rol (líneas 113 y 134);
   - en `avisos/worker.js`: `ROLES`, la expresión `PRUEBA` y `EXTRAS`;
   - en `agente/worker.js`: `JEFE_DE_PRUEBA` y la comparación `rol === 'jefe'`.
3. Los límites de uso **no son iguales en los dos Workers**. El agente tiene **8 por minuto y 150 por día** (`agente/worker.js` línea 26). El de avisos tiene 20 y 300 (`avisos/worker.js` línea 37).
4. Hoy **solo la Jefe** puede usar el agente con Gemini (`esJefe`, `agente/worker.js` líneas 75-93). El riesgo de que «500 personas agoten Gemini» no existe hoy. Aparecería solo si se abre el agente a más roles.

---

## Resumen (1 página)

| # | Término | Para qué sirve en Control | Veredicto | Esfuerzo (horas, estimado) | Prioridad (1 = primero) |
|---|---|---|---|---|---|
| 2 | Análisis de requerimientos | Saber qué pide de verdad GEOCOL antes de programar más, y poder probar que se cumplió | **Hacerlo ahora** | 20-30 h (incluye entrevistas) | **1** |
| 3 | Requisitos de cumplimiento (Ley 1581) | No pasar a datos reales sin aviso de privacidad, autorización, contratos con proveedores ni plan de incidentes | **Hacerlo ahora**, antes de cualquier dato real | 25-40 h técnicas + tiempo de jurídica | **2** |
| 4 | Contraseñas encriptadas | Firebase ya guarda las claves con *hash* (no se pueden revertir). Falta configurar la política en la consola, activar la doble verificación y apagar las cuentas de prueba | **Hacerlo ahora** (es configuración, no programación) | 4-8 h | **3** |
| 5 | Rate limit (límite de uso) | Que nadie gaste el cupo de Gemini ni llene de avisos. El límite actual está en memoria y es aproximado | **Hacerlo antes del paso a real** | 6-12 h | **4** |
| 1 | Roles y permisos dinámicos | Que la Jefe cree «plantillas de rol» sin tocar código | **Hacerlo después**, en etapas. Los 15 roles base siguen fijos | Etapa 1: 16-24 h. Todo dinámico: 60-100 h (no recomendado) | **5** |
| 6 | CORS | Que solo la página de Control pueda llamar a los Workers desde un navegador | **Hacerlo en el paso a real**. Hoy está bien hecho, pero el origen es compartido | 2-4 h | **6** |
| 7 | PostgreSQL | Reportes y cruces (Helisa, Power BI) | **No conviene migrar.** Después, si hace falta, una **copia de solo lectura** para reportes | Copia para reportes: 30-50 h | **7** |

**Los 5 hallazgos más importantes**

1. **El plan gratis de Gemini no sirve para datos reales.** Los términos oficiales dicen: *«Do not submit sensitive, confidential, or personal information to the Unpaid Services»* (no mande información sensible, confidencial ni personal a los servicios gratis). También dicen que personas de Google pueden leer lo que se envía (confirmado: https://aistudio.google.com/docs/terms). En la app real, los correos de reuniones con comunidades no pueden ir al plan gratis. Hay dos salidas: usar el plan de pago, que cuesta y necesita tu «sí», o no usar el agente con correos reales.
2. **La demo vive en un «origen» compartido.** `https://jrivadeneiramejia1-source.github.io` es el mismo origen para **todas** las páginas de GitHub Pages de esa cuenta. CORS no las distingue. Además, esas páginas comparten el almacenamiento del navegador, que es donde Firebase guarda la sesión y la caché de datos. **La copia real debe tener su propio dominio.**
3. **Lo que más limita el crecimiento no es Firestore, sino dos decisiones de la app:**
   - **Las fotos y firmas van dentro de los documentos**, como texto base64 (`vehiculos.js` línea 265; firma de hasta 80.000 caracteres en `firestore.rules` línea 194). Un documento de Firestore aguanta como máximo **1 MiB** (confirmado).
   - **Cada sesión escucha colecciones completas** (`app.js` líneas 252-268 y `nube.js` línea 223), incluido `movimientos`, que crece sin parar.

   Arreglar esto vale más que migrar a PostgreSQL.
4. **La regla de «clave de 10 caracteres» existe solo en la pantalla** (`app.js` línea 121). Quien llame directo a Firebase con la configuración pública se la salta. Hay que fijarla en la consola de Firebase en modo **Require** (obligatorio).
5. **No hay aviso de privacidad ni autorización de datos en la app.** Busqué «privacidad», «tratamiento», «habeas» y «1581» y no encontré nada. Las actas de Equipos piden **cédula y firma** (`equipos.js` líneas 2-3). Las reuniones tienen que ver con comunidades étnicas, y el **origen étnico es un dato sensible** según el artículo 5 de la Ley 1581 (confirmado, texto literal).

---

## 1. Roles dinámicos y permisos dinámicos

### a) Qué es
- **Rol:** un «cargo dentro de la app» que trae un paquete de permisos (por ejemplo, Bodega puede recibir compras).
- **Roles fijos:** los paquetes están escritos en el código. Para crear o cambiar uno hay que programar y volver a publicar.
- **Roles dinámicos:** los paquetes se guardan como datos y la Jefe los crea o edita desde una pantalla.

Ejemplo de la vida diaria: en un colegio, los cargos «rector» y «profesor» son fijos. Pero el coordinador puede decidir, con una planilla, que la profesora de química también abra el laboratorio. Él cambia la planilla, no el reglamento.

### b) Cómo está hoy en Control
- **Roles fijos en código:** hay 15 en `personas.js` (líneas 12-48: ROLES con `permisos` por módulo).
  - Las reglas los repiten en `ROLES()` (línea 37) y en `baseDe()`, el nivel base de cada rol (líneas 92-109).
  - Los Workers también los repiten: `avisos/worker.js` en `ROLES`, `PRUEBA` y `EXTRAS` (líneas 32-35), y `agente/worker.js` en `JEFE_DE_PRUEBA` y `rol === 'jefe'`.
- **Ya hay una parte «dinámica»:**
  - La Jefe puede cambiar el nivel de cada persona por módulo. Se guarda en `usuarios/<uid>.permisos`, y las reglas lo leen en `nivel()` (líneas 114-118).
  - Los niveles permitidos están en `NIVELES` (`personas.js` líneas 107-112) y en la función `permisosOk` de las reglas.
  - Los «permisos extra» (`compra`, `actas`, `encargada`) solo valen para su rol (líneas 113 y 134).
- **Las reglas casi no preguntan por el rol: preguntan por el nivel.** Por ejemplo, `nivel('inventario') == 'coordina'` para autorizar compras. El rol aparece solo en pocas ramas: `r == 'conductor'`, `'administrativo'`, Gerente con extra `general` y Jefe. Esto es clave para el diseño.
- **Lo que siempre queda fijo:** Gerentes y Jefe solo se crean desde la consola (`codigosDireccion`, línea 737 y siguientes). La Jefe no puede tocar a otra Jefe ni a un Gerente (línea 716). Nadie se cambia a sí mismo (línea 715).
- **El hueco:** si la empresa necesita un cargo nuevo, por ejemplo «Almacenista de Guamal», hoy hay dos caminos:
  - escoger el rol más parecido y ajustarle niveles a mano, persona por persona;
  - programar un rol nuevo en 5 o más sitios y medir otra vez el límite de 1000 expresiones.

  Además, no queda registro de quién cambió los permisos de quién.

### c) En qué le serviría a Control
- **Crear plantillas una vez y aplicarlas a muchas personas.** Ejemplos:
  - «Almacenista Guamal»: rol base Bodega, Vehículos «solo ver».
  - «Profesional de campo con carro»: rol base Profesional, Vehículos «reporta».

  Con 500 personas, cambiar niveles a mano una por una es lento y da errores.
- **Cambiar una plantilla y que se actualicen todos los que la usan.** Por ejemplo, si el área de SGI deja de ver Reuniones.
- **Auditoría:** saber quién le dio a quién qué permiso y cuándo. La revisoría fiscal y el oficial de cumplimiento lo van a pedir (estimado).

### d) Cómo implementarlo en ESTA app

**Ideas que conviene conocer**
- **RBAC** (control por rol: «Bodega puede recibir»): es lo que tiene Control hoy.
- **ABAC** (control por atributos del dato o de la persona: «solo lo que yo pedí», «compras de más de 5 millones», «solo mi bodega»): Control ya tiene piezas de esto, como `pideUid`, `montoGerente` y la `bodega` de cada movimiento.
- **Recomendación:** usar **RBAC para decidir qué módulo y nivel** tiene cada quien, y **ABAC para decidir qué registros** ve o toca. No conviene pasar todo a ABAC: cada condición gasta expresiones de las reglas, y el margen es de unas 40 (SEGURIDAD.md, «Tercera revisión», punto 6).
- **Mínimo privilegio:** cada persona recibe solo lo que necesita. Por eso una plantilla nueva debe empezar en «solo ver» o «sin acceso».
- **Separación de funciones:** nadie autoriza lo suyo. Ya está en las reglas, con `noEsMia()` (línea 399), `pideCorreo != autorizaCorreo` (línea 626) y la regla de que la Jefe no revisa sus propias actas. **Esto debe seguir fijo en las reglas.** Una plantilla nunca puede quitarlo.

**Las tres opciones**

| Opción | Cómo funciona | A favor | En contra |
|---|---|---|---|
| **A. Roles en Firestore, leídos por las reglas con `get()`** | Una colección `roles/{id}` con los niveles. La regla `nivel()` hace `get(/roles/$(perfil().rol))` | De verdad dinámico | Las reglas permiten **10 llamadas `get/exists/getAfter`** por solicitud y **20** en lotes y transacciones. Cada `get()` **se cobra como lectura, aunque la regla rechace**. Hay un tope de **1.000 expresiones** por solicitud (confirmado). Algunas reglas de Vehículos y Reuniones ya hacen varios `get()`/`getAfter()`. Hay que medir |
| **B. Custom claims** (datos extra dentro del token de sesión) | Un servidor con permisos de administrador escribe `{rol, niveles}` dentro del token | Las reglas leen `request.auth.token` sin gastar `get()` | Solo se escriben con el **Admin SDK**, desde un servidor con privilegios. El tamaño máximo es **1000 bytes**. El cambio llega cuando se emite un token nuevo: al volver a entrar, cuando vence el token o al forzar con `getIdToken(true)` (confirmado). El tiempo exacto que tarda es por confirmar (se suele decir 1 hora). Hace falta guardar una **llave de cuenta de servicio** en Cloudflare, que es un secreto muy poderoso. Además, **pausar una cuenta no sería inmediato** |
| **C. Plantillas copiadas al perfil (recomendada)** | La plantilla vive en Firestore solo para la pantalla. Al aplicarla, la app **copia** `rol`, `permisos` y `extras` al documento `usuarios/<uid>` | Las reglas siguen leyendo el perfil como hoy, sin `get()` nuevo. Las 265 pruebas siguen valiendo. Pausar sigue siendo inmediato | No permite inventar niveles nuevos sin programar (y eso es bueno: cada nivel tiene su lógica en las reglas). Cambiar una plantilla implica reescribir los perfiles que la usan |

**Mi recomendación: opción C.** Ni A ni B por ahora.
- **A** pone en riesgo el margen de expresiones y de llamadas `get()`, justo en las reglas más cargadas.
- **B** obliga a montar un servidor con llave de administrador, y pausar una cuenta deja de ser inmediato.

**Modelo de datos propuesto (opción C)**

```
plantillasRol/{id}
  nombre        texto (3-60), p. ej. "Almacenista Guamal"
  rolBase       uno de los 15 roles de trabajo (nunca 'jefe' ni 'gerente')
  permisos      { equipos, inventario, vehiculos, reuniones }  // solo valores de NIVELES o 'no'
  extras        lista (solo los que sirven para rolBase)
  descripcion   texto corto
  activa        sí/no
  creadaPor, creadaEn (hora del servidor), version (número)

usuarios/{uid}            (lo que ya existe, más un campo)
  rol, activo, extras, permisos     // igual que hoy: es lo que leen las reglas
  plantillaId                       // NUEVO: solo para la pantalla y la auditoría

auditoriaPermisos/{id}    (solo se crea; nunca se cambia ni se borra)
  quien (uid y correo de la Jefe), aQuien (uid), antes {rol, permisos, extras},
  despues {rol, permisos, extras}, plantillaId, en (request.time)
```

**Qué sigue fijo en el código (y debe seguir así)**
- Los 15 roles base, porque algunas reglas preguntan por `r == 'conductor'` o `'administrativo'`.
- Los niveles de `NIVELES`, porque cada nivel tiene su lógica en las reglas.
- Jefe, Gerente y Gerente general, que solo se crean desde la consola.
- La separación de funciones.
- El cambio de monto, que solo hace el Gerente general.

**Ruta de migración por etapas**
1. **Etapa 0 (2-4 h):** escribir en una tabla la matriz actual de rol, módulo y nivel, a partir de `personas.js`. Validarla con la Jefe. Hace parte del análisis de requerimientos (término 2).
2. **Etapa 1 (16-24 h): plantillas.**
   - Pantalla en «Personas y permisos» (`gente.js`) para crear, editar y aplicar plantillas.
   - Reglas nuevas para `plantillasRol`: solo la Jefe con cuenta propia; `rolBase in ROLES()` y no de Dirección; `permisosOk(permisos)`.
   - **Un cambio pequeño en la regla de `usuarios`.** Hoy solo deja cambiar `['rol','activo','extras','permisos']` (línea 717), así que hay que **sumar `plantillaId`**.
   - Regla de solo crear para `auditoriaPermisos`, escrita en el mismo lote que el cambio del perfil.
   - **Pruebas:** las 265 actuales deben seguir pasando. Sumar unas 15 nuevas: crear plantilla, aplicarla, intentar plantilla con rol `jefe`, intentar un nivel inválido, intentar borrar la auditoría, una Jefe aplicándose una plantilla a sí misma. Medir el margen de expresiones con el método del relleno que ya usaste (K, en SEGURIDAD.md).
3. **Etapa 2 (4-6 h):** en los Workers, dejar de repetir la lista de roles. Ya leen el perfil de Firestore (`avisos/worker.js` líneas 148-160). Basta con exigir que `rol` sea texto y que `activo` sea verdadero. Así se borra una de las copias.
4. **Etapa 3 (solo si de verdad se necesita, 40-80 h):** opción A para algún módulo concreto. Antes hay que medir llamadas `get()` y expresiones en las reglas más pesadas (crear compra del Gerente general, entregas de vehículos).

### e) Esfuerzo, costo y riesgos
- **Esfuerzo:** etapas 0 a 2 suman unas **22-34 h** (estimado).
- **Costo mensual:** casi cero. Cambiar una plantilla que usan 100 personas son unas 200 escrituras: el perfil más la auditoría. Las escrituras cuestan US$ 0,09 por 100.000 (dato verificado del encargo).
- **Riesgos:**
  - Que una plantilla le dé de más a mucha gente de una sola vez. Para evitarlo, mostrar una vista previa de «a quién afecta» y guardar la auditoría.
  - Que la Jefe, con una cuenta robada, cambie a muchos. La doble verificación (término 4) ayuda.
- **Acordar con la empresa:** quién aprueba una plantilla nueva (¿solo la Jefe, o la Jefe más la Gerencia?) y cada cuánto se revisan los permisos (por ejemplo, cada 6 meses).

### f) Veredicto
**Hacerlo después**, en la etapa 1, cuando el análisis de requerimientos confirme qué cargos reales existen. Roles 100 % dinámicos (opción A o B): **así no**. Mejor plantillas copiadas al perfil, porque mantienen las reglas simples, las 265 pruebas y la pausa inmediata.

### g) Fuentes
- Límites de las reglas (10/20 llamadas, 1.000 expresiones, 256 KB): https://firebase.google.com/docs/firestore/security/rules-structure (confirmado)
- `get()` se cobra aunque se rechace: https://firebase.google.com/docs/firestore/security/rules-conditions (confirmado)
- Custom claims (1000 bytes, Admin SDK, propagación, `getIdToken(true)`): https://firebase.google.com/docs/auth/admin/custom-claims (confirmado)

---

## 2. Análisis de requerimientos

### a) Qué es
Es la disciplina de **averiguar, escribir, ordenar y validar qué debe hacer un sistema antes de programarlo**. Se parte de lo que dicen las personas que lo van a usar.

Ejemplo de la vida diaria: antes de construir una casa, el maestro de obra pregunta cuántos viven ahí, si hay niños, cuánta plata hay y qué no puede faltar. Eso lo anota en un plano que el dueño firma. Si después el dueño dice «yo quería dos baños», el plano muestra qué se acordó.

**Las piezas**
- **Requisito funcional:** lo que el sistema hace. Ejemplo: «Bodega registra una salida».
- **Requisito no funcional (RNF):** cómo lo hace. Ejemplos: rápido, seguro, sin señal, accesible.
- **Restricción:** algo que no se puede cambiar. Ejemplos: «3 bodegas fijas», «Microsoft 365 ya pagado», «sin presupuesto para servidores».
- **Historia de usuario:** el requisito contado como frase. «Como [rol], quiero [algo], para [beneficio].»
- **Criterios de aceptación:** cómo se comprueba que quedó bien. Se escriben como «Dado… cuando… entonces…».
- **Priorización MoSCoW**, por las iniciales en inglés:
  - **M**ust: debe tener;
  - **S**hould: debería;
  - **C**ould: podría;
  - **W**on't: esta vez no.
- **Trazabilidad:** poder seguir el hilo pregunta → requisito → issue → código → prueba.
- **Entrevistas con interesados:** hablar con cada tipo de persona que usa o paga la app.
- **Validación:** mostrarle a esa persona lo escrito, o la pantalla, y que diga «sí, eso es».

### b) Cómo está hoy en Control
- **Lo que hay:**
  - Muchos requisitos están **escritos como comentarios** en el código (`firestore.rules` líneas 2-30, `equipos.js` líneas 1-10, `vehiculos.js` líneas 1-10) y en `GUIA-DE-LA-APP.md`, que tiene una tabla «quién puede qué» en la sección 17.
  - Las pruebas automáticas son, en la práctica, **criterios de aceptación** ya comprobados: 265 pruebas de reglas y unas 789 del navegador.
  - El repo usa GitHub Issues con 5 etiquetas de triage (`docs/agents/triage-labels.md`).
- **Los huecos:**
  - Varios requisitos son **supuestos tuyos**, no de GEOCOL. Por ejemplo, «Bodega es un supuesto mío» (GUIA sección 15) y el respaldo del Gerente a los 2 días, sin definir si son días corridos o hábiles (SEGURIDAD.md).
  - No hay **requisitos no funcionales** escritos: cuántos usuarios a la vez, tiempos de respuesta, qué pasa sin señal, respaldos.
  - No hay una lista priorizada acordada con la empresa.

### c) En qué le serviría a Control
- **Evita programar lo que nadie pidió** y descubre lo que falta. Ejemplos: pedidos de material con varias líneas, préstamo de herramientas, cómo se cruza con Helisa.
- **Antes de pedir plata,** le da a la Gerencia un documento claro de qué se entrega, qué no y en qué orden.
- **Las respuestas de las entrevistas deciden otros términos de este informe:**
  - si los conductores trabajan sin señal → término 7 y RNF;
  - si Contabilidad necesita reportes → término 7;
  - si hay cargos que no encajan en los 15 roles → término 1.

### d) Cómo implementarlo

**(i) Plantilla de requisito, lista para usar** (sirve como cuerpo de un issue)

```markdown
## Requisito: <título corto, con palabras del glosario de la app>
**Tipo:** Funcional | No funcional | Restricción
**Módulo:** Equipos | Inventario | Vehículos | Reuniones | Toda la app
**Quién lo pidió y cuándo:** <cargo> — <fecha de la entrevista>
**Historia:** Como <rol>, quiero <qué>, para <para qué>.
**Prioridad (MoSCoW):** Debe | Debería | Podría | Esta vez no
**Criterios de aceptación:**
- Dado <situación>, cuando <acción>, entonces <resultado que se puede comprobar>.
- ...
**Reglas de negocio / permisos:** <quién puede, quién no, montos, bodegas>
**Datos personales que toca:** <ninguno | nombres, cédulas, teléfonos, fotos, firmas>
**Fuera de alcance:** <lo que NO incluye>
**Cómo se prueba:** <prueba de reglas, prueba de navegador, prueba manual en celular>
**Trazabilidad:** pregunta #<n> de la entrevista → issue #<n> → PR #<n> → prueba «<nombre>»
**Validado por:** <cargo> el <fecha> («sí, eso es»)
```

**(ii) Ejemplo lleno: Inventario y Compras**

```markdown
## Requisito: Autorización de una compra en dos pasos según el monto
**Tipo:** Funcional — **Módulo:** Inventario (Compras)
**Quién lo pidió:** Coordinación de compras y Gerencia — <fecha por definir en la entrevista>
**Historia:** Como Coordinador de compras, quiero autorizar las compras hasta el monto que fija el
Gerente general y que las de más pasen a él, para que nadie gaste de más sin una segunda firma.
**Prioridad:** Debe
**Criterios de aceptación:**
- Dado un pedido de $3.000.000 y el monto del Gerente en $5.000.000, cuando el Coordinador lo
  autoriza, entonces queda «autorizado» y Compras lo ve en su lista.
- Dado un pedido de $7.000.000, cuando el Coordinador lo aprueba, entonces queda «por-gerente»
  y solo el Gerente general puede pasarlo a «autorizado» o «rechazado».
- Dado un pedido que hizo el propio Coordinador, cuando intenta autorizarlo, entonces Firebase lo
  rechaza (nadie autoriza lo suyo).
- Dado cualquier paso, entonces el historial crece en una línea con el correo de quien decidió y la
  hora del servidor, y no se puede borrar.
**Reglas de negocio:** el monto lo cambia solo el Gerente general (ajustesApp/compras). La Jefe NO autoriza.
**Datos personales:** nombre y correo de quien pide y de quien autoriza; foto de las cotizaciones.
**Fuera de alcance:** pagos y causación contable (se hacen en Helisa).
**Cómo se prueba:** pruebas/reglas.mjs (ya existen casos de autorización y de «nadie autoriza lo suyo»)
y una prueba manual con cuentas propias en el Firebase real.
**Pregunta abierta para la entrevista:** ¿el monto es con o sin IVA? ¿varía por proyecto?
**Validado por:** <pendiente>
```

**(iii) Preguntas para entrevistar a los interesados de GEOCOL** (unos 30-45 minutos por persona; grabar solo con permiso)

*Jefe de operaciones y Gerencia*
1. ¿Qué problema concreto debe resolver Control en los primeros 3 meses? ¿Cómo sabremos que funcionó? Pido un número, por ejemplo «menos compras sin autorización».
2. ¿Qué cargos reales van a usar la app y cuántas personas hay en cada uno? ¿Hay cargos que no encajan en los roles actuales?
3. ¿El monto que pasa al Gerente general es con IVA o sin IVA? ¿Es igual para todos los proyectos?
4. Si quien autoriza no responde, ¿cuántos días se espera? ¿Corridos o hábiles? ¿Quién lo reemplaza?
5. ¿Quién decide si se compra el plan de pago de algún servicio y hasta qué valor mensual?

*Bodega y Compras*

6. Hoy, ¿cómo saben cuánto hay de cada artículo en cada bodega? ¿Cada cuánto cuentan?
7. ¿Un pedido de material trae varios artículos a la vez? ¿Se prestan herramientas que deben volver?
8. ¿Cuántas cotizaciones exige la empresa por compra? ¿Desde qué monto?
9. ¿Qué pasa cuando llega menos de lo comprado o llega dañado?

*Conductores y Transporte*

10. ¿En qué tramos no hay señal (Guajira, Guamal)? ¿Cuánto tiempo pasan sin señal?
11. ¿Qué celular usan (marca, si es Android o iPhone, si es propio o de la empresa)? ¿Tienen plan de datos?
12. ¿Qué fotos son obligatorias en cada salida y llegada? ¿Alguien las revisa? ¿Por cuánto tiempo se guardan?

*Soporte y Equipos*

13. ¿Quién firma el acta de entrega de un equipo? ¿Lo hace en el celular del Encargado o en el suyo? ¿Se le da copia?
14. ¿Cuántos equipos hay y cuántas entregas o devoluciones se hacen al mes?

*Contabilidad y Financiera*

15. ¿Qué reportes necesitan de Control y cada cuánto (mensual, por proyecto, por centro de costo)?
16. ¿Qué datos deben pasar a Helisa y en qué formato importa Helisa (Excel, CSV, plano)? ¿Quién los pasa hoy?
17. ¿Cuánto tiempo deben guardarse las compras, facturas y movimientos, por norma contable o tributaria?

*Jurídica y cumplimiento (y Reuniones)*

18. ¿La empresa tiene política de tratamiento de datos y está inscrita en el RNBD? ¿Quién es el oficial de datos?
19. En las reuniones con comunidades, ¿qué datos de personas de la comunidad se registran (nombres, firmas, fotos)? ¿Hay acuerdos con las comunidades sobre esos datos?
20. Si un día la app no funciona, ¿cuánto tiempo puede la empresa trabajar sin ella? ¿Qué se hace mientras tanto?

**(iv) Cómo llevarlo con los GitHub Issues que ya tiene el repo**
- **Un issue por requisito**, con la plantilla (i) como cuerpo: `gh issue create --title "..." --body-file requisito.md`.
- **El repo es público:** solo datos inventados. Nada de nombres de personas de las entrevistas, cifras reales de la empresa ni nombres de comunidades. Lo sensible va en la copia privada.
- **Flujo con las 5 etiquetas** (`docs/agents/triage-labels.md`):
  1. Todo requisito nuevo entra con `needs-triage` (lo revisas tú).
  2. Si falta una respuesta de la empresa → `needs-info`, con la pregunta escrita en un comentario.
  3. Cuando tiene criterios de aceptación claros y está validado → `ready-for-agent` si lo puede programar un agente, o `ready-for-human` si necesita una decisión, una configuración en una consola o una prueba en un celular real.
  4. Si la empresa dice «esta vez no» → `wontfix`, con el motivo en un comentario. Así queda trazado.
- **Para MoSCoW y el tipo**, sugiero (tú decides) sumar etiquetas como `moscow:debe`, `moscow:deberia`, `moscow:podria`, `rnf` y `restriccion`. El repo hoy no las tiene.
- **Un issue padre por módulo** (por ejemplo «Requisitos de Inventario») con sub-issues, como ya explica `docs/agents/issue-tracker.md` (`--parent`). Los bloqueos se marcan con `--blocked-by`.
- **Trazabilidad:**
  - el PR dice `Cierra #n`;
  - la prueba de `pruebas/reglas.mjs` lleva en su nombre el número del issue, por ejemplo `'#42 coordinador no autoriza lo suyo'`.
- **Glosario:** `docs/agents/domain.md` dice que no se proponga crear `GLOSSARY.md` de entrada. Se crea cuando de verdad se acuerda una palabra. En los issues, usar las palabras de la app (Jefe, Bodega, compra, pedido de material).

**(v) Requisitos no funcionales que faltan por definir** (propuesta para discutir; todos son estimados míos)

| RNF | Pregunta a cerrar | Propuesta inicial |
|---|---|---|
| Disponibilidad | ¿Cuánto tiempo caída es aceptable? | En horario laboral, que dependa solo de Firebase y Cloudflare. Escribir qué hacer si fallan, por ejemplo una planilla de respaldo |
| Tiempo de respuesta con 500 usuarios | ¿Cuánto puede tardar abrir Inventario? | Menos de 3 s con buena señal (estimado). **Riesgo real:** hoy cada sesión escucha colecciones **completas** (`app.js` líneas 259-262: `articulos`, `movimientos`, `compras`…). Con 10.000 artículos y un kárdex que crece, la primera carga se vuelve lenta y cara. Ver término 7 |
| Costo por lecturas | ¿Hay techo mensual? | Ejemplo (estimado): 400 personas que abren Inventario una vez al día y leen 10.000 artículos son 4 millones de lecturas al día. A US$ 0,03 por 100.000 da unos US$ 1,2 al día, o **≈ US$ 36 al mes**, solo por artículos. Más todo `movimientos` para quien lo ve. Paginar o filtrar por bodega lo baja mucho |
| Sin señal (La Guajira) | ¿Qué se debe poder hacer sin señal? | Firestore ya tiene caché en el dispositivo (`nube.js` línea 61, `persistentLocalCache`). **Pero `sw.js` no guarda en caché los archivos de la app** (solo el lector de códigos): si se abre la app sin señal y sin haberla dejado abierta, no carga. Los movimientos de stock con transacción **no** se guardan sin señal (SEGURIDAD.md). Definir qué pantallas deben funcionar sin señal (por ejemplo, la salida del carro) |
| Respaldo | ¿Cada cuánto, por cuánto tiempo, quién restaura? | Activar los respaldos programados o la recuperación a un punto en el tiempo de Firestore en el proyecto real. Precio por confirmar. Probar una restauración |
| Auditoría | ¿Qué cambios deben quedar registrados? | Ya hay historial que solo crece en compras y equipos. Falta en permisos (término 1) y en borrados |
| Accesibilidad | ¿Hay personas con baja visión o celulares viejos? | Tomar WCAG 2.2 nivel AA como guía (contraste, tamaño de botones, textos alternativos en fotos) |
| Privacidad | ¿Quién ve cédulas y fotos? | Ver término 3 |
| Tamaño de fotos | ¿Calidad mínima? | Hoy van en base64 dentro del documento, y el límite es 1 MiB por documento (confirmado). Con 5+5 fotos por viaje, mover a almacenamiento de archivos (R2 o Storage) |

### e) Esfuerzo, costo y riesgos
- **Esfuerzo:** 20-30 h (estimado). Unas 8-10 h de entrevistas (7 perfiles), 8-12 h para escribir y priorizar, y 4-6 h para validar.
- **Costo:** ninguno en dinero.
- **Riesgos:**
  - Que la empresa no dé tiempo para las entrevistas. Se puede hacer por grupos o con un formulario de Microsoft Forms, que ya pagan con M365.
  - Que salgan muchos «Debe». Por eso cada «Debe» necesita un responsable que lo defienda.

### f) Veredicto
**Hacerlo ahora**, primero que todo. Es barato y decide casi todo lo demás: qué roles hacen falta, qué datos se guardan, qué tan importante es trabajar sin señal y si se necesitan reportes en PostgreSQL.

### g) Fuentes
- Norma de ingeniería de requisitos ISO/IEC/IEEE 29148:2018 (referencia): https://www.iso.org/standard/72089.html (por confirmar el contenido; no la leí, es de pago)
- MoSCoW (Agile Business Consortium, DSDM): https://www.agilebusiness.org/dsdm-project-framework/moscow-prioririsation.html (por confirmar; no la abrí)
- WCAG 2.2 (W3C): https://www.w3.org/TR/WCAG22/ (referencia)
- Límite de 1 MiB por documento: https://firebase.google.com/docs/firestore/quotas (confirmado)
- Archivos del repo: `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md`, `docs/agents/domain.md`

---

## 3. Requisitos de cumplimiento (compliance)

> **Aviso:** no soy abogado. Esto es una guía técnica para preparar la conversación con el **área jurídica de GEOCOL**, que es la que decide. Cada punto dice si lo leí en la norma oficial («confirmado en fuente») o si debe validarse («por validar con jurídica»).
> Las páginas de la Secretaría del Senado y de Función Pública respondieron con error 503 (no disponibles). Leí la Ley 1581, el Decreto 1377 y el Decreto 2364 en el **normograma oficial de la Cancillería** (cancilleria.gov.co), que reproduce el texto oficial.

### a) Qué es
**Compliance** (cumplimiento) es asegurarse de que la app y la empresa siguen las leyes que les aplican. En Colombia, la principal para Control es la de **protección de datos personales**, también llamada *habeas data*: el derecho de cada persona a saber, corregir y pedir que se borren sus datos.

Ejemplo de la vida diaria: si le das tu cédula al vigilante de un edificio, el edificio debe decirte para qué la anota, no puede venderla y debe borrarla cuando ya no la necesite.

### b) Cómo está hoy en Control (datos personales que maneja)

| Dato | Dónde está en Control | Observación |
|---|---|---|
| Nombres y cargos | `personas.js` (organigrama en la demo pública) y perfiles `usuarios` | En la demo pública hay nombres reales con tu autorización. Pero **el titular del dato es cada persona, no tú**: hay que validar con jurídica que la empresa y las personas lo autorizaron (por validar con jurídica) |
| Correos | Authentication y `usuarios.correo`, `pideCorreo`, `autorizaCorreo` | Necesarios para la seguridad |
| **Cédulas** | Actas de Equipos (`equipos.js` líneas 2-3 y 75-82: «nombre, cédula… firma de quien recibe con su cédula») | Dato personal. En la demo son inventadas (`datos-demo.js` línea 27) |
| **Firmas** dibujadas | Actas (`firestore.rules` línea 194, `firmaOk`: imagen PNG de hasta 80.000 caracteres dentro del documento) | Ver Ley 527 / Decreto 2364 más abajo |
| **Fotos** | Novedades de vehículos, salidas y llegadas, recibos de tanqueo, cotizaciones (base64 dentro de los documentos) | Pueden salir personas, placas o documentos |
| Teléfonos | Proveedores (`inventario.js` línea 667). Las suscripciones de avisos van en Cloudflare KV (`avisos/worker.js`), aunque no son números de teléfono | |
| Reuniones con comunidades | `reuniones`, `necesidades`, actas de reunión, `buzon` (correos), y el agente que manda el correo a Gemini | Relación con **origen étnico** (dato sensible) |
| Avisos de la campana | `avisos`: **cualquiera con sesión puede leer los de todos** (GUIA sección 15) | Hueco reconocido en el repo |

**Lo que falta hoy** (verificado buscando en el código):
- no hay aviso de privacidad;
- no hay autorización del titular;
- no hay forma de atender una consulta o un reclamo;
- no hay plan de retención ni de borrado;
- la mayoría de las reglas dicen `allow delete: if false` (bueno para el rastro, pero hay que resolver cómo se suprime cuando la ley lo exige).

### c) Requisito por requisito

**1. Ley 1581 de 2012: principios y autorización**
- **Qué exige:** el tratamiento necesita el *«consentimiento, previo, expreso e informado del Titular»* (art. 4, literal c, principio de libertad). Debe tener una **finalidad legítima informada** (art. 4 b) y **medidas de seguridad** técnicas, humanas y administrativas (art. 4 g). → **confirmado en fuente**.
- **Casos sin autorización:** el art. 10 permite tratar sin autorización en algunos casos, como datos públicos o urgencias médicas. Que los datos de empleados para fines laborales entren en alguna excepción → **por validar con jurídica**.
- **A qué parte de Control toca:**
  - el registro (código o invitación);
  - las actas de Equipos (cédula y firma);
  - las fotos de vehículos;
  - las reuniones.
- **Qué cambiar:**
  - una casilla de «Autorizo el tratamiento…» con enlace a la política, al crear la cuenta;
  - guardar en el perfil qué versión se aceptó y cuándo (`autorizacionDatos: { version, en }`);
  - en el acta de Equipos, un texto de autorización que firma quien recibe.

**2. Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015): política de tratamiento**
- **Qué exige:** el responsable debe tener una **política de tratamiento** *«en un lenguaje claro y sencillo»* y darla a conocer. Debe incluir, al menos, razón social, domicilio, correo y teléfono, finalidades, derechos del titular, el área que atiende los reclamos y el procedimiento (art. 13, compilado en el 2.2.2.25.3.1). La autorización puede darse por escrito, de forma oral o *«mediante conductas inequívocas»* (art. 7). → **confirmado en fuente**.
- **Qué cambiar:** la política la redacta jurídica. La app solo la enlaza: pie de página, pantalla de entrada y menú.

**3. Datos sensibles**
- **Qué exige:** el art. 5 de la Ley 1581 dice, textualmente, que son sensibles *«aquellos que revelen el origen racial o étnico, la orientación política, las convicciones religiosas… los datos relativos a la salud, a la vida sexual y los datos biométricos»*. El art. 6 **prohíbe** tratarlos salvo excepciones, como la autorización explícita. El art. 6 del Decreto 1377 obliga a **informar que el titular no está obligado a autorizar** datos sensibles. → **confirmado en fuente**.
- **A qué parte de Control toca:**
  - Listas de asistentes a reuniones ligadas a una comunidad indígena, porque revelan pertenencia étnica.
  - Actas de reunión con nombres o fotos de personas de la comunidad.
  - Las firmas: si se capturan datos del trazo, como velocidad o presión, podrían considerarse biométricas. Una imagen PNG simple probablemente no lo es → **por validar con jurídica**.
- **Qué cambiar:**
  - **no guardar en Control datos de personas de las comunidades** si no hace falta (minimizar);
  - si hace falta, que tengan permiso aparte, solo los vean los roles que los necesitan y lleven autorización explícita.

**4. Registro Nacional de Bases de Datos (RNBD)**
- **Qué exige:** el art. 25 de la Ley 1581 crea el RNBD, *«el directorio público de las bases de datos sujetas a Tratamiento»* (confirmado en fuente).
- **A quién obliga:** el Decreto 090 de 2018 limitó la obligación a sociedades y entidades sin ánimo de lucro con **activos totales superiores a 100.000 UVT**, y a las entidades públicas. Las bases nuevas se inscriben **dentro de los 2 meses** siguientes a su creación. → Lo leí en resúmenes de prensa jurídica y en el gestor normativo de Función Pública, que no cargó. Queda **por confirmar en el texto oficial y por validar con jurídica**.
- **Pendientes:** si sigue vigente igual en 2026, el valor de la UVT de 2026 y los activos de GEOCOL → **por confirmar**. No convertí 100.000 UVT a pesos porque el valor cambia cada año.
- **Qué hacer:** jurídica revisa si GEOCOL está obligada. Si lo está, la base «Control» se inscribe o se suma a la inscripción existente, declarando que hay encargados en el exterior.

**5. Responsable y encargado del tratamiento**
- **Qué exige:** el **responsable** decide para qué y cómo se tratan los datos. El **encargado** los trata por cuenta del responsable (art. 3) → **confirmado en fuente**. Los deberes de cada uno están en los arts. 17 y 18.
- **En Control:**
  - **Responsable:** GEOCOL Consultores S.A. No eres tú, ni Jeiler como persona.
  - **Encargados:**
    - Google, por Firebase. Google dice que *«generally operates as a "data processor"»* (en general actúa como encargado; confirmado: https://firebase.google.com/support/privacy).
    - Cloudflare, por los Workers, el KV con suscripciones de avisos y los registros (*logs*).
    - Microsoft, si se usa Entra ID o SharePoint.
    - Google, otra vez, por Gemini.
    - GitHub Pages, que solo sirve los archivos de la página (pero en la demo esos archivos llevan los nombres del organigrama).
- **Qué cambiar:**
  - que las cuentas de Firebase, Cloudflare y Microsoft estén **a nombre de la empresa**, como ya está planeado;
  - aceptar los términos de tratamiento de datos de cada proveedor (los de Firebase están en https://firebase.google.com/terms/data-processing-terms);
  - que jurídica revise si con eso basta como «contrato de transmisión». El art. 25 del Decreto 1377, que lo regula, aparece en el normograma como **«no compilado» en el Decreto 1074**, así que su vigencia está **por validar con jurídica**.

**6. Transferencia y transmisión internacional (datos en servidores fuera de Colombia)**
- **Qué exige:** el art. 26 de la Ley 1581 **prohíbe transferir** datos a países sin nivel adecuado de protección, salvo excepciones, como la autorización *«expresa e inequívoca»* del titular. El art. 24 del Decreto 1377 (compilado en el 2.2.2.25.5.1) dice que la **transmisión** de responsable a encargado **no requiere informar al titular ni su consentimiento cuando exista un contrato**. → **confirmado en fuente**.
- **País:** Firestore no tiene región en Colombia. Las más cercanas son São Paulo (`southamerica-east1`) y Santiago (`southamerica-west1`). Lo vi en la documentación de ubicaciones; la región **no se puede cambiar después de crear la base** (por confirmar en la página oficial).
- **Estados Unidos:** que esté en la lista de países con nivel adecuado viene de la Circular Externa 005 de 2017 de la SIC, según lo leí en firmas de abogados y en normogramas. Si sigue vigente en la Circular Única actual → **por confirmar / por validar con jurídica**.
- **Qué cambiar:**
  - escoger la región del Firebase real con jurídica, antes de crearlo;
  - mencionar en la política que hay encargados en el exterior.

**7. Plazos de retención (cuánto tiempo se guardan)**
- **Qué exige:** solo se guardan los datos *«durante el tiempo que sea razonable y necesario»* según la finalidad, y teniendo en cuenta aspectos *«administrativos, contables, fiscales, jurídicos e históricos»*. Cumplida la finalidad, se suprimen (Decreto 1377, art. 11, compilado en el 2.2.2.25.2.8) → **confirmado en fuente**.
- **Qué cambiar:**
  - una tabla de retención acordada con jurídica y contabilidad (por ejemplo: fotos de viaje X meses, actas de equipos mientras la persona sea empleada más X años, compras según la norma contable). Los plazos concretos → **por validar con jurídica**;
  - en la app, un proceso de **anonimizar** (cambiar nombre y cédula por «retirado-123») en vez de borrar, para no romper el kárdex;
  - las políticas TTL de Firestore (borrado automático por fecha) pueden servir para fotos viejas, una vez estén fuera de los documentos.

**8. Derechos del titular: consultar, corregir, suprimir**
- **Qué exige:** las **consultas** se atienden en máximo **10 días hábiles**, prorrogables 5. Los **reclamos** (corregir, suprimir), en máximo **15 días hábiles**, prorrogables 8 (arts. 14 y 15 de la Ley 1581) → **confirmado en fuente**.
- **Qué cambiar:**
  - un correo o formulario de la empresa para estas solicitudes;
  - en la app, que la Jefe pueda exportar «todo lo de una persona». Ya existen los Excel; faltaría un filtro por persona;
  - corregir nombre o cédula en actas. Hoy el historial no se reescribe: la corrección se hace con un paso nuevo que deje rastro.

**9. Incidentes de seguridad**
- **Qué exige:** el responsable debe *informar a la autoridad de protección de datos* cuando haya violaciones a los códigos de seguridad y riesgos en la administración de la información (art. 17, literal n). El encargado tiene el mismo deber (art. 18, literal k, que nombra a la SIC) → **confirmado en fuente**.
- **Plazo:** el plazo de **15 días hábiles** para reportar al RNBD aparece en guías de la SIC y de firmas de abogados, pero no lo leí en la Circular Única → **por confirmar / por validar con jurídica**.
- **Qué cambiar:** un plan corto de incidentes que diga:
  - quién decide;
  - cómo se pausan cuentas (ya existe `activo`);
  - cómo se cambian claves y llaves (Gemini, VAPID, robot del buzón);
  - cómo se revisan los *logs* de Cloudflare y Firebase;
  - quién avisa a la SIC y a las personas afectadas.

**10. Datos de comunidades indígenas y consulta previa**
- **Lo que encontré:**
  - El origen étnico es dato sensible (art. 5, confirmado).
  - La consulta previa se apoya en el Convenio 169 de la OIT, aprobado por la Ley 21 de 1991. Es una obligación del Estado frente a medidas que afectan directamente a pueblos étnicos (por validar con jurídica).
  - En la sentencia C-748 de 2011, la Corte Constitucional revisó la Ley 1581 y concluyó que esa ley general no requería consulta previa, porque no regula un tratamiento dirigido directamente a comunidades étnicas (lo vi citado en el resultado de búsqueda; por validar con jurídica).
  - La SIC ya ha dado órdenes a entidades indígenas de salud por mal manejo de datos sensibles. Eso muestra que el riesgo también existe **dentro** de la comunidad.
- **Lo que NO encontré:** una norma colombiana de protección de datos **específica** para datos de comunidades indígenas, más allá de lo anterior. **No afirmo que exista.**
- **Cuidados que recomiendo** (buena práctica, no ley):
  - acordar con cada comunidad, dentro del proceso, qué datos se registran y quién los ve;
  - no subir documentos de la comunidad a servicios de IA gratis;
  - guardar los **archivos irreemplazables** en modo de **solo agregar, nunca cambiar ni borrar**: copias con versión, y bloqueo de borrado en el almacenamiento (R2 y SharePoint tienen opciones de retención; precio y detalle por confirmar);
  - guardar una **huella (hash SHA-256)** de cada archivo para demostrar que no se alteró.

**11. ISO/IEC 27001** (norma de gestión de seguridad de la información)
- **No es obligatoria por ley** para GEOCOL (por validar con jurídica). Certifica a una **organización**, no a una app.
- Sirve como lista de chequeo: control de accesos, respaldos, gestión de incidentes, proveedores.
- **Veredicto:** no buscar la certificación ahora. Usar sus ideas en el plan de incidentes y en la revisión de permisos.

**12. Firma y documentos electrónicos (Ley 527 de 1999 y Decreto 2364 de 2012, compilado en el Decreto 1074 de 2015)**
- **Aplica a las actas firmadas en pantalla.** El Decreto 2364 dice:
  - la firma electrónica tiene la misma validez que la manuscrita si es *«tan confiable como apropiada»* para el fin (art. 3 y art. 5);
  - es confiable si los datos de creación *«corresponden exclusivamente al firmante»* y si *«es posible detectar cualquier alteración no autorizada del mensaje de datos, hecha después del momento de la firma»* (art. 4);
  - se presume válida la firma electrónica pactada mediante acuerdo entre las partes (art. 7).

  → **confirmado en fuente** (Decreto 2364). El texto de la Ley 527 no lo pude extraer, así que cito el decreto que la reglamenta.
- **Hueco en Control:**
  - La persona firma con el dedo **en la sesión del Encargado de equipos**, así que no queda probado que solo ella firmó.
  - La firma es una imagen dentro del documento, sin «sello» que muestre si el acta cambió después. El historial solo crece, y eso ayuda.
- **Qué cambiar:**
  1. Al firmar, calcular un **hash SHA-256** del contenido del acta más la firma, y guardarlo con la hora del servidor (`request.time`). Las reglas ya exigen que el historial no se reescriba.
  2. Guardar el **PDF del acta** en almacenamiento de solo lectura y mandarle copia a la persona por correo.
  3. Que la empresa incluya en el contrato de trabajo o en un documento de bienvenida un **acuerdo de uso de firma electrónica** (art. 7 del Decreto 2364).
  4. A futuro, que la persona firme desde **su propia sesión**, con su cuenta de Microsoft.

  → **por validar con jurídica** qué nivel de firma se exige para las actas.

### d) Cómo implementarlo (pasos en esta app)
1. **Jurídica entrega:** política de tratamiento, texto de autorización (general y de datos sensibles), tabla de retención, decisión sobre la región y sobre el RNBD. (Fuera de la app.)
2. **App (8-12 h):**
   - pantalla de autorización al registrarse (`app.js`, `nube.js`);
   - campo `autorizacionDatos` en `usuarios`, con un cambio en la regla `create` (línea 708) que lo exija;
   - enlace a la política en el pie de página y en la entrada.
3. **Actas (6-10 h):** texto de autorización y de firma electrónica, hash SHA-256 (con `crypto.subtle`, que ya usan los Workers), PDF a almacenamiento. Pruebas de reglas: el acta sin hash o sin autorización no se crea.
4. **Cerrar la lectura de `avisos` por destinatario (4-6 h):** pendiente reconocido en la GUIA. Hay que medir expresiones.
5. **Gemini:** en la app real, **solo con plan de pago** (necesita tu «sí» y el de la empresa). Si no, apagar el agente y usar la respuesta de respaldo que ya existe.
6. **Exportar los datos de una persona y anonimizarla (6-10 h).**
7. **Plan de incidentes de 1 página** (2 h, con jurídica).

### e) Esfuerzo, costo y riesgos
- **Esfuerzo:** 25-40 h técnicas (estimado), más el tiempo de jurídica.
- **Costo:** la app no tiene costo extra. Gemini de pago tiene costo por uso → **por confirmar** en la página de precios de Google.
- **Riesgo legal:** la SIC puede multar hasta **2.000 salarios mínimos mensuales** (art. 23, confirmado en fuente).
- **Riesgo de reputación:** con comunidades indígenas, una filtración daña la relación de consulta previa (estimado).

### f) Veredicto
**Hacerlo ahora**, al menos la parte de jurídica y el plan. **Ningún dato real entra a Control sin:**
- política;
- autorización;
- región decidida;
- cuentas a nombre de la empresa;
- Gemini fuera del plan gratis.

### g) Fuentes
- Ley 1581 de 2012 (normograma de la Cancillería, texto oficial): https://cancilleria.gov.co/sites/default/files/Normograma/docs/ley_1581_2012.htm (confirmado). La Secretaría del Senado (http://www.secretariasenado.gov.co/senado/basedoc/ley_1581_2012.html) y Función Pública (https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981) dieron error 503.
- Decreto 1377 de 2013: https://cancilleria.gov.co/sites/default/files/Normograma/docs/decreto_1377_2013.htm (confirmado)
- Decreto 2364 de 2012 (firma electrónica): https://cancilleria.gov.co/sites/default/files/Normograma/docs/decreto_2364_2012.htm (confirmado)
- Decreto 090 de 2018 (RNBD): https://www.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=85039 (no lo abrí; resumen de prensa en https://www.asuntoslegales.com.co, por confirmar)
- Circular Externa 005 de 2017 de la SIC (países adecuados): https://cancilleria.gov.co/sites/default/files/Normograma/docs/circular_superindustria_0005_2017.htm (no la leí completa; por confirmar si sigue vigente)
- Guía de incidentes de la SIC, citada por terceros: https://www.ambitojuridico.com/sites/default/files/BancoMedios/Archivos/guia_gestion_incidentes_dic21_2020.pdf (por confirmar)
- Firebase como encargado: https://firebase.google.com/support/privacy (confirmado)
- Términos de Gemini (plan gratis y datos personales): https://aistudio.google.com/docs/terms (confirmado)
- Ubicaciones de Firestore: https://firebase.google.com/docs/firestore/locations (vista en resultados de búsqueda; por confirmar)
- Comunicado de la SIC sobre una entidad indígena de salud: https://sedeelectronica.sic.gov.co/comunicado/mediante-orden-administrativa-la-sic-busca-blindar-el-tratamiento-de-la-informacion-relacionada-con-la-salud-y-las-decisiones (visto en resultados de búsqueda)

---
## 4. Contraseñas encriptadas

### a) Qué es
Hay que separar dos cosas que se suelen confundir:
- **Encriptar (cifrar):** esconder un dato con una llave. **Con la llave se puede volver a leer.** Si alguien roba las claves cifradas y también la llave, ve todas las claves.
- **Hash con sal:** pasar la clave por una «licuadora» matemática que no tiene reversa. La **sal** es un dato al azar, distinto para cada persona, que se mezcla antes. Así, dos personas con la misma clave quedan con resultados distintos. Para entrar, se licúa otra vez lo que la persona escribe y se compara.

Ejemplo de la vida diaria: cifrar es guardar la clave en una caja fuerte (con la llave, se abre). El hash es como la huella que deja un zapato en barro: sirve para comprobar que es el mismo zapato, pero con la huella no se fabrica el zapato.

**Para guardar contraseñas se usa hash con sal, nunca cifrado** (OWASP, confirmado).

### b) Cómo está hoy en Control
- **Firebase Authentication guarda las claves**, no la app. Firebase usa *«a modified Firebase version of the scrypt hashing algorithm»* (una versión modificada del algoritmo de hash scrypt; confirmado). Scrypt es uno de los algoritmos que recomienda OWASP.
- **La app nunca guarda claves.** Revisé `nube.js`:
  - la clave solo pasa a `signInWithEmailAndPassword` y `createUserWithEmailAndPassword` (líneas 152 y 157);
  - en `localStorage` solo se guardan el tema y la marca de los avisos (`comun.js` línea 107, `app.js` línea 332, `push.js` línea 9);
  - las reglas y los datos de ejemplo no tienen claves.
- **Claves que sí aparecen en el repo:**
  - `CLAVE_DEMO` de las personas de prueba (`personas.js` línea 8): **inventada y pública a propósito**.
  - En las pruebas, valores falsos como `'clave-de-prueba'` (`pruebas/agente.mjs` línea 62).
  - El robot del buzón (`buzon/Codigo.gs`): su clave **no está en el código**, se lee de las «Propiedades del script» (línea 35). Bien hecho.
- **Lo que ya está bien:**
  - Correo confirmado obligatorio en las reglas (`email_verified`, línea 56).
  - Mensajes iguales para «no existe» y «clave mala», que es la protección contra enumeración: así nadie averigua qué correos tienen cuenta (`nube.js` línea 192).
  - Aviso de `auth/too-many-requests` cuando Firebase frena los intentos (`nube.js` línea 22).
  - Recuperación de clave sin decir si el correo existe (`app.js` línea 587).
- **Huecos reales:**
  1. **El mínimo de 10 caracteres solo se revisa en la pantalla** (`app.js` línea 121). La API de Firebase se puede llamar directo con la configuración pública, que no es secreta. Firebase permite fijar una **política de contraseñas**: mínimo de 6 a 30 caracteres, tipos de caracteres, y modo **Require** (obligatorio) o **Notify** (solo avisa) (confirmado). Hay que configurarla en la consola: mínimo 10 (o más) y modo Require.
  2. **No hay doble verificación (MFA).** En Firebase, MFA por SMS o TOTP (código de una app como Microsoft Authenticator) **requiere pasar a «Firebase Authentication with Identity Platform»** y que el correo esté confirmado. TOTP pide el SDK web modular 9.19.1 o más nuevo; la app usa el 10.12.2, así que sirve (confirmado). Identity Platform es gratis hasta **50.000 usuarios activos al mes** en el plan Blaze. Los proveedores SAML/OIDC son gratis solo hasta **50 usuarios activos al mes** (confirmado en https://firebase.google.com/pricing). Los SMS se cobran aparte.
  3. **Personas de prueba con clave pública.** En la copia real hay que apagarlas en tres sitios:
     - `config.js` (`PERSONAS_PRUEBA = false`);
     - el interruptor de Firestore (`ajustesApp/seguridad`);
     - **el código de las reglas y de los Workers**, quitando `correoDePrueba`, `PRUEBA` y `JEFE_DE_PRUEBA`. Así lo dice la «Lista antes de pasar a uso real» de la GUIA.

     Además, hay que **borrar esas cuentas** en Authentication.
  4. **Cuenta robot del buzón:** tiene clave y no puede tener MFA. Que la clave sea larga, única y guardada solo en las Propiedades del script. Que las reglas solo le dejen escribir en `buzon` (ya lo hace `esRobotBuzon`). En la versión real, cambiarla si alguien deja de administrar el script.
  5. **Entrar con Google acepta cualquier cuenta de Gmail.** Lo frena el ingreso por invitación o por código, que ya existe. En la copia real conviene exigir el dominio de la empresa.

### c) En qué le serviría a Control
- **MFA:** protege las cuentas que más daño pueden hacer, la **Jefe** (maneja personas y permisos) y el **Gerente general** (autoriza las compras grandes). Una clave robada por *phishing* (correo falso) no alcanza.
- **La política en la consola** hace que la regla de 10 caracteres valga aunque alguien se salte la pantalla.

### d) Cómo implementarlo
1. **Consola de Firebase del proyecto real** (1 h):
   - Authentication > Configuración (Settings) > Política de contraseñas (Password policy): mínimo **12** (sugerencia), modo **Require**.
   - Revisar que esté activa la protección contra enumeración de correos (Email enumeration protection). Viene activa por defecto en proyectos creados desde el 15 de septiembre de 2023 (confirmado).
2. **Sobre el largo:** NIST (la guía de identidad digital del gobierno de EE. UU., versión 800-63-4) pide **mínimo 15 caracteres cuando la clave es el único factor, u 8 si hay MFA**. También pide comparar contra una lista de claves comunes y **no** exigir mezclas raras de caracteres ni cambios periódicos (confirmado). Recomiendo frases de clave largas, más MFA para los cargos de Dirección.
3. **Dos caminos para MFA:**
   - **Camino 1, Entra ID (cuenta de Microsoft de la empresa). Recomendado si la empresa lo aprueba.**
     - Proveedor `microsoft.com` de Firebase con el parámetro `tenant` (inquilino) de GEOCOL, para que **solo** entren cuentas de la empresa (confirmado).
     - La clave y el MFA los maneja Microsoft. Control nunca ve la clave.
     - Usar el **proveedor integrado `microsoft.com`**, no un proveedor OIDC genérico: el genérico entra en el tramo de 50 usuarios gratis y después cobra por usuario.
     - Que el MFA de Microsoft esté incluido en Business Basic/Standard (por ejemplo, con los «valores predeterminados de seguridad» o con acceso condicional) → **por confirmar** con el administrador de M365.
     - **Prueba obligatoria:** que el token llegue con `email_verified = true`. Las reglas lo exigen (línea 56). Si llega en falso, nadie de Microsoft podría entrar.
     - La documentación de Firebase dice que, para identificar a la persona, se use el dato `oid` y no `sub` (confirmado).
   - **Camino 2, MFA de Firebase:** pasar a Identity Platform (requiere el plan Blaze) y activar TOTP. Programar la inscripción en `nube.js` y `app.js` (8-12 h). Sirve si la empresa no quiere Entra ID.
4. **Reglas de oro** (para escribir en la GUIA):
   - nunca guardar claves en Firestore, `localStorage`, Excel ni en el repo;
   - nunca mandar claves por correo, WhatsApp o chat; para dar acceso, usar invitación o «olvidé mi clave»;
   - los secretos (Gemini, VAPID, robot) se pegan solo en Cloudflare, Firebase o Apps Script.
5. **Cómo probarlo:**
   - intentar crear una cuenta con 9 caracteres llamando directo a la API REST de Firebase: debe fallar;
   - entrar con una cuenta con MFA;
   - entrar con una cuenta Microsoft de otro inquilino: debe fallar.

**No hay que «encriptar las contraseñas en la app».** Hacer criptografía propia es **una mala idea**:
- La app es JavaScript que corre en el navegador: cualquier llave que se ponga ahí la ve todo el mundo.
- Una clave que se puede revertir es justamente lo que no se debe tener.
- Firebase o Microsoft ya hacen el hash con sal, y bien.

### e) Esfuerzo, costo y riesgos
- **Esfuerzo:** 4-8 h (estimado). Política más pruebas: 2 h. Apagar las personas de prueba en reglas y Workers, con sus pruebas: 2-4 h. MFA de Firebase, si se escoge: 8-12 h más.
- **Costo:** USD 0 con Entra ID integrado o con TOTP, por debajo de 50.000 usuarios activos al mes. SMS: se cobra por mensaje → **por confirmar** la tarifa.
- **Riesgo:** dejar a alguien por fuera al activar el modo Require. Las cuentas que ya existen con clave corta deben cambiarla; la documentación sugiere usar Notify para ellas.

### f) Veredicto
**Hacerlo ahora** en la copia real: política en la consola, apagar las personas de prueba y decidir Entra ID o TOTP para Dirección. **No** programar cifrado propio.

### g) Fuentes
- Algoritmo scrypt modificado: https://firebase.google.com/docs/auth/admin/import-users (confirmado)
- Política de contraseñas y enumeración: https://firebase.google.com/docs/auth/web/password-auth (confirmado)
- MFA (SMS, requiere Identity Platform y correo confirmado): https://firebase.google.com/docs/auth/web/multi-factor (confirmado)
- TOTP: https://firebase.google.com/docs/auth/web/totp-mfa (confirmado)
- Proveedor Microsoft y `tenant`: https://firebase.google.com/docs/auth/web/microsoft-oauth (confirmado)
- Precios (50.000 usuarios activos al mes; 50 para SAML/OIDC): https://firebase.google.com/pricing (confirmado)
- OWASP, almacenamiento de contraseñas: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (confirmado)
- NIST SP 800-63B-4: https://pages.nist.gov/800-63-4/sp800-63b.html (confirmado)

---

## 5. Rate limit (límite de uso)

### a) Qué es
Es un tope de **cuántas veces puede alguien usar un servicio en un tiempo dado**. Sirve para tres cosas:
- que un error de programación o un atacante no gaste todo el cupo, por ejemplo el gratis de Gemini;
- que no se llene a la gente de avisos;
- que no suba la factura.

Ejemplo de la vida diaria: el cajero automático que solo deja sacar cierta plata al día.

**Formas de contar**
- **Ventana fija:** «20 por minuto», y el contador vuelve a cero en cada minuto exacto. Es simple, pero alguien puede hacer 20 a las 10:00:59 y otras 20 a las 10:01:00.
- **Ventana deslizante:** cuenta lo de los **últimos 60 segundos**, sin importar la hora exacta. Es más justa. Es la que usa Control hoy, guardando las horas de cada uso.
- **Cubeta de fichas (token bucket):** cada persona tiene una cubeta con fichas que se rellena poco a poco, y cada uso gasta una ficha. Permite ráfagas cortas y controla el promedio.

### b) Cómo está hoy en Control
- **Agente** (`agente/worker.js` líneas 26 y 94-102):
  - **8 por minuto y 150 por día**, por cuenta, con ventana deslizante en un `Map` en memoria.
  - El comentario del código lo reconoce: es **aproximado**, porque Cloudflare puede correr **varias copias** del Worker en distintas ciudades y cada copia tiene su propia memoria. Además, la memoria se borra cuando Cloudflare recicla la copia.
  - Se revisa **después** de `esJefe()`, que lee Firestore. Una persona que ya pasó su límite igual hace gastar lecturas.
- **Avisos** (`avisos/worker.js` líneas 37 y 163-170):
  - **20 por minuto y 300 por día**, igual de aproximado.
  - Solo se aplica en `/avisar`, no en `/suscribir` (que tiene tope de 5 teléfonos por cuenta).
  - También se revisa después de leer el perfil en Firestore (línea 280, `identidad()`).
- **Firebase:** no hay límite propio. Las reglas de Firestore **no cuentan por tiempo**. Hay un truco: guardar «última escritura» en un documento y exigir `request.time > ultima + duración`. Funciona, pero gasta expresiones y solo sirve para casos puntuales.

### c) En qué le serviría a Control
- **Gemini:**
  - Hoy lo usa **solo la Jefe**.
  - Los límites de Gemini son **por proyecto, no por clave**. Se miden en peticiones por minuto, tokens por minuto y peticiones por día. El cupo diario se reinicia a **medianoche, hora del Pacífico** (en Colombia, 2 o 3 de la mañana) (confirmado).
  - Si mañana se abre el agente a otros roles, lo importante es un **tope global del proyecto por día**, no solo uno por persona.
- **Avisos:** que una cuenta robada no mande cientos de notificaciones.
- **Firebase Auth:** sus límites también afectan el lanzamiento (confirmado, plan gratis Spark):
  - **100 cuentas nuevas por hora por IP**: si 50 personas se registran desde la misma oficina con la misma IP pública, se puede chocar;
  - **1.000 correos de verificación al día**;
  - **150 correos de «olvidé mi clave» al día**.

  En Blaze suben a 100.000 y 10.000. Con 500 personas, conviene **registrar por grupos** o estar en Blaze el día del lanzamiento.

### d) Opciones comparadas (todas confirmadas en la documentación de Cloudflare)

| Opción | Cómo cuenta | Exactitud | Plan y costo |
|---|---|---|---|
| **En memoria (lo de hoy)** | Por copia del Worker | Aproximado y se pierde | Gratis |
| **Binding de Rate Limiting de Workers** | `env.LIMITE.limit({ key: uid })`. Periodo **solo de 10 o 60 segundos** | Aproximado, **por ubicación de Cloudflare**, «eventualmente consistente» (se pone al día con un pequeño retraso). Cloudflare recomienda usar el uid como llave, **no la IP** | Disponible para producción desde septiembre de 2025. El precio no aparece en la página de precios → **por confirmar** |
| **Durable Objects** (un «objeto» único en el mundo que guarda un contador) | Exacto: todas las peticiones de una llave pasan por el mismo objeto | **Exacto y global** | En el plan gratis, solo los que guardan en SQLite: **100.000 peticiones al día**. Plan de pago: 1 millón al mes incluido, después US$ 0,15 por millón |
| **KV** | Leer, sumar y escribir | **Malo para contar**: es eventualmente consistente y el plan gratis permite solo **1.000 escrituras al día** | Pago: 1 millón de escrituras al mes incluidas, después US$ 5 por millón |
| **Reglas de Rate Limiting del WAF** (cortafuegos de Cloudflare) | Por IP, en el borde | — | Plan Free: **1 regla**, cuenta **solo por IP**, periodo de **10 s**. Pro: 2, Business: 5. Funcionan sobre un **dominio propio en Cloudflare**; en `*.workers.dev` → por confirmar. Contar por IP es malo con datos móviles, porque muchos comparten IP |
| **App Check de Firebase** | No cuenta: comprueba que la petición viene **de la app de verdad** | — | El proveedor reCAPTCHA Enterprise cobra por evaluación por encima de un cupo gratis; el cupo está **por confirmar**. El token se renueva unas 2 veces por hora con la duración por defecto de 1 hora (configurable de 30 minutos a 7 días) (confirmado) |

### e) Recomendación concreta
1. **Mover el límite antes de leer Firestore** en los dos Workers, justo después de `revisarToken()` (`agente/worker.js` línea 113, `avisos/worker.js` línea 277). Ahorra lecturas y es un cambio de 2 líneas por Worker. Ajustar sus pruebas (`pruebas/agente.mjs`, `pruebas/worker.mjs`).
2. **Por minuto:** cambiar el `Map` por el **binding de Rate Limiting**, con periodo de 60 s y llave = uid. Es más estable que la memoria y casi no lleva código. Se configura en el `wrangler` o en Settings > Bindings del Worker.
3. **Por día y global para Gemini:** un **Durable Object** pequeño que lleve:
   - el tope por persona (150 al día);
   - un **tope del proyecto** un poco por debajo del cupo diario real de Gemini (el número exacto se mira en AI Studio, **por confirmar**).

   Con un solo usuario (la Jefe) esto puede esperar. Se vuelve necesario si el agente se abre a más gente.
4. **Si el agente se abre a más roles, para que no se agote Gemini:**
   - que la app **no llame automáticamente**, solo con el botón «Leer con el agente»;
   - guardar el resultado por correo, para que el mismo correo no se lea dos veces (llave = hash del texto);
   - usar la **respuesta de respaldo** que ya existe cuando se acaba el cupo.
5. **App Check:** activarlo en Firestore y también verificarlo en los Workers:
   - el encabezado es `X-Firebase-AppCheck`;
   - las llaves públicas están en `https://firebaseappcheck.googleapis.com/v1/jwks`;
   - hay que revisar emisor, audiencia y vencimiento (confirmado).

   **Ojo:** hay que sumar `X-Firebase-AppCheck` a `Access-Control-Allow-Headers` en `cors()` (término 6). Si no, el navegador bloquea la petición.
6. **Lanzamiento:** registrar a las 500 personas por grupos, o pasar a Blaze ese día (límites de correo de Auth).

**Esfuerzo (estimado):** pasos 1-2: 3-4 h. Paso 3: 4-6 h. App Check en la app y los Workers: 4-6 h. **Total: 6-12 h** para lo básico (pasos 1, 2 y 6).

**Costo mensual:**
- Workers gratis: 100.000 peticiones al día; alcanza para la demo.
- Workers de pago: **US$ 5 al mes** con 10 millones de peticiones incluidas (confirmado). Probablemente necesario en la versión real si se agregan Durable Objects con más uso o más tiempo de CPU (estimado).
- Durable Objects: dentro del plan gratis con este volumen (estimado).
- reCAPTCHA de App Check: **por confirmar**. Como estimado: 500 personas × 2 renovaciones por hora × 8 horas × 22 días son unas 176.000 evaluaciones al mes, que se pueden reducir alargando la duración del token.

### f) Veredicto
**Hacerlo antes del paso a real**: pasos 1, 2 y 6, y App Check. El Durable Object, **después**, si el agente se abre a más gente. Las reglas del WAF por IP: **así no**, porque la gente con datos móviles comparte IP. Mejor contar por uid dentro del Worker.

### g) Fuentes
- Binding de Rate Limiting: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ (confirmado). Anuncio de que está listo para producción: https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/
- Reglas del WAF por plan: https://developers.cloudflare.com/waf/rate-limiting-rules/ (confirmado)
- Precios de Durable Objects: https://developers.cloudflare.com/durable-objects/platform/pricing/ (confirmado)
- Precios de KV: https://developers.cloudflare.com/kv/platform/pricing/ (confirmado)
- Precios de Workers: https://developers.cloudflare.com/workers/platform/pricing/ (confirmado)
- Límites de Firebase Auth: https://firebase.google.com/docs/auth/limits (confirmado)
- Límites de Gemini (por proyecto, reinicio a medianoche del Pacífico): https://aistudio.google.com/docs/rate-limits (confirmado; las cifras del plan gratis por modelo no aparecían en la página)
- App Check en un servidor propio: https://firebase.google.com/docs/app-check/custom-resource-backend (confirmado). Con reCAPTCHA Enterprise: https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider (confirmado)

---

## 6. CORS

### a) Qué es
**CORS** (Cross-Origin Resource Sharing, «compartir recursos entre orígenes») es la regla con la que **el navegador** decide si una página de un sitio puede leer la respuesta de otro sitio.
- El **origen** es la combinación de protocolo, dominio y puerto, por ejemplo `https://algo.github.io`. **La ruta (`/demo-app-control/`) no cuenta.**
- El servidor responde con `Access-Control-Allow-Origin: <origen permitido>`. Si el origen de la página no está ahí, el navegador no le deja leer la respuesta.
- **Solicitud previa (preflight):** antes de un POST con `Content-Type: application/json` o con el encabezado `Authorization`, el navegador pregunta primero con un `OPTIONS`: «¿me dejas hacer POST con estos encabezados?». Solo si le dicen que sí, manda la petición de verdad (MDN, confirmado).
- **`*` (cualquier origen)** no se permite junto con credenciales (cookies). MDN dice que el servidor *«must not specify the "*" wildcard»* en ese caso (confirmado). Aun sin cookies, `*` deja que **cualquier página** use tu servicio desde el navegador de una víctima.
- **Muy importante:** CORS **solo lo cumplen los navegadores**. Un programa como `curl` o un script puede llamar al Worker y poner el `Origin` que quiera. **CORS no reemplaza revisar el token.**

Ejemplo de la vida diaria: el portero de un conjunto (el navegador) solo deja entrar a los domicilios que el apartamento autorizó por citófono. Pero alguien que se salta la reja (curl) no pasa por el portero. Por eso la puerta del apartamento también tiene llave (el token).

### b) Cómo está hoy en Control
- **Los dos Workers** tienen `origenPermitido` (`agente/worker.js` líneas 27-29 y 31; `avisos/worker.js` líneas 27-28 y 79):
  - lista fija con `https://jrivadeneiramejia1-source.github.io`;
  - una expresión que acepta `http://localhost:<puerto>` y `http://127.0.0.1:<puerto>`.
- **`cors(origen)`** devuelve el origen exacto (no `*`), los métodos y los encabezados `Content-Type, Authorization`, `Access-Control-Max-Age: 86400` y **`Vary: Origin`**. MDN recomienda `Vary: Origin` cuando el origen permitido cambia (confirmado). **Bien hecho.**
- **OPTIONS:** responde 204 con los encabezados si el origen está permitido, y 403 si no (agente línea 109, avisos línea 261). **Bien.**
- **POST sin `Origin` o con origen no permitido → 403.** El origen `"null"` (páginas abiertas desde un archivo o desde un *sandbox*) no pasa, porque no está en la lista. **Bien.**
- **Ambos verifican el token de Firebase** (firma RS256, proyecto, vencimiento) y leen el rol de la base. Esa es la protección real. **Bien.**
- **Los riesgos que encontré:**
  1. **Origen compartido de GitHub Pages.** `https://jrivadeneiramejia1-source.github.io` es el **mismo origen para todos los repos publicados con Pages en esa cuenta**, porque la ruta no cuenta. Cualquier otra página tuya en GitHub Pages pasa el CORS de los Workers. Además, **comparte con Control el almacenamiento del navegador**: IndexedDB, que es donde Firebase guarda la sesión y la caché de Firestore, y `localStorage`. Si una de esas páginas tuviera un fallo, podría leer la sesión de Control. Para la demo es aceptable. **Para la app real, no.**
  2. **La lista está escrita fija en el código.** Al pasar a un dominio propio o a Cloudflare Pages, hay que cambiar el código de los dos Workers y volver a publicarlos.
  3. **`localhost` aceptado en producción.** Sirve para las pruebas, pero en la versión real cualquier programa en el computador de un usuario que sirva en `localhost` pasaría el CORS. El riesgo es bajo, porque igual necesita el token, pero sobra.
  4. **`Access-Control-Allow-Headers` no incluye `X-Firebase-AppCheck`.** Si se activa App Check (término 5), el preflight fallará hasta agregarlo.
  5. `Max-Age: 86400` (24 h): los navegadores lo recortan a su propio máximo, y R2 menciona unas 2 h. No es un fallo, solo no esperar 24 h.

### c) En qué le serviría a Control
- **En los Workers:** que solo la página de Control (y no otra página web) use el agente y los avisos desde el navegador de un empleado con sesión abierta.
- **En las fotos:** si el navegador sube las fotos directo a R2 o a SharePoint, el almacenamiento debe permitir el origen de Control.

### d) Cómo configurarlo bien
**Workers (cambio sugerido, 2-3 h):**
- Leer la lista de orígenes de una **variable de entorno** (`ORIGENES = "https://control.geocol.example"`, texto, no secreto) en vez de tenerla fija.
- Dejar `localhost` solo si existe una variable `MODO_PRUEBAS = "1"`.
- Agregar `X-Firebase-AppCheck` a los encabezados permitidos.
- Mantener `Vary: Origin`, el 403 para orígenes desconocidos y, sobre todo, la verificación del token.
- **Pruebas:** en `pruebas/worker.mjs` y `pruebas/agente.mjs`, un origen de otra cuenta de GitHub Pages da 403, `null` da 403 y el preflight con `X-Firebase-AppCheck` da 204.

**Cloudflare R2, si se guardan fotos allí (confirmado):**
- Bucket > Settings > CORS Policy, con un JSON como:
  `[{"AllowedOrigins":["https://<dominio-de-control>"],"AllowedMethods":["PUT","GET"],"AllowedHeaders":["Content-Type"],"MaxAgeSeconds":3600}]`
- Hace falta si el navegador sube o baja **directo** con URL prefirmadas (enlaces temporales con permiso incluido). Sin CORS, *«browser-based uploads… using presigned URLs will fail»*.
- El origen va sin ruta, y cada puerto de `localhost` es una entrada aparte.
- Un cambio tarda hasta 30 s en aplicarse.
- Una URL prefirmada vencida responde 403 **sin** encabezados CORS, y la app no puede leer el error.
- **Recomendación:** que la app le pida al Worker una URL prefirmada de corta duración (el Worker verifica el token y el rol) y suba directo a R2. Así las fotos no pasan por el Worker ni gastan su CPU.

**Firebase Storage, si se usara:**
- Las subidas con el SDK de Firebase funcionan sin configurar nada (por confirmar).
- Para **descargar directo en el navegador** hay que configurar CORS del bucket con `gsutil cors set cors.json gs://<bucket>` (confirmado). El ejemplo oficial permite GET desde cualquier origen; en la versión real, poner el dominio de Control.

**Microsoft Graph / SharePoint:**
- La API de OneDrive/Graph **soporta CORS** para aplicaciones de una sola página en JavaScript (confirmado).
- Para descargar no se usa `/content`, que responde con una redirección 302 prohibida en preflight. Se usa la propiedad `@microsoft.graph.downloadUrl`, que es un enlace ya autenticado (confirmado).
- **¿Hace falta configurar CORS?**
  - Si el navegador llama a Graph directo, Microsoft ya responde con CORS; no se configura nada en SharePoint. Pero la app necesita un token de Microsoft en el navegador, con permisos sobre SharePoint.
  - Si lo hace el **Worker**, CORS no aplica entre el Worker y Graph (no hay navegador de por medio); solo aplica entre Control y el Worker.
- Para subir archivos grandes, Graph usa `createUploadSession` y luego PUT por partes a `uploadUrl`. Si ese PUT necesita o no `Authorization` desde el navegador, y su CORS → **por confirmar con una prueba**.
- **Recomendación:** que el Worker hable con Graph, con permisos limitados a un solo sitio de SharePoint. Así el navegador no maneja tokens de SharePoint.

### e) Lista de verificación para el paso a real
1. [ ] Dominio propio para Control (por ejemplo, un subdominio de la empresa en Cloudflare Pages). **Nunca** el mismo `*.github.io` de la demo.
2. [ ] Lista de orígenes de los Workers en una variable, con solo ese dominio. Sin `localhost`.
3. [ ] Dominio agregado en Firebase Authentication > Dominios autorizados, y quitar los de la demo.
4. [ ] `X-Firebase-AppCheck` en los encabezados permitidos, si se usa App Check.
5. [ ] CORS de R2 o Storage solo con el dominio de Control y solo los métodos que se usan.
6. [ ] Prueba con `curl` sin token → 401, con `Origin` falso → 403, y desde la página real → 200.
7. [ ] Revisar que ningún Worker responda `Access-Control-Allow-Origin: *`.

**Esfuerzo:** 2-4 h (estimado). **Costo:** ninguno.

### f) Veredicto
**Hacerlo en el paso a real.** Hoy está bien hecho para una demo. Lo urgente es **no usar el origen compartido de GitHub Pages para la app con datos reales**.

### g) Fuentes
- MDN, CORS: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS (confirmado)
- MDN, política del mismo origen (qué es un origen): https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy (referencia; no la abrí en esta sesión)
- R2, CORS: https://developers.cloudflare.com/r2/buckets/cors/ (confirmado)
- Firebase Storage, descargas y CORS: https://firebase.google.com/docs/storage/web/download-files (confirmado)
- OneDrive/Graph, CORS: https://learn.microsoft.com/en-us/onedrive/developer/rest-api/concepts/working-with-cors (confirmado)
- Graph, sesión de subida: https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession (no la leí completa)

---

## 7. PostgreSQL

### a) Qué es
- **Base de datos relacional:** guarda la información en **tablas** con filas y columnas, como hojas de Excel, conectadas entre sí por **llaves**. Por ejemplo, cada línea de compra apunta a su compra y a su artículo. Se consulta con **SQL**, un lenguaje para preguntar: «suma lo comprado por proyecto en noviembre».
- **PostgreSQL:** la base relacional de código abierto más usada. Es gratis y la ofrecen muchos proveedores.
- **Firestore** (lo que usa Control): es **NoSQL de documentos**. Cada registro es un «documento» suelto, como una ficha, agrupado en colecciones. Es muy bueno para **tiempo real** y para trabajar sin conexión. Es más débil para cruzar y sumar mucha información.

Ejemplo de la vida diaria: Firestore es un archivador de fichas que te avisa al instante cuando alguien cambia una. PostgreSQL es un libro contable con columnas fijas donde es fácil sumar y cruzar, pero no te avisa solo.

### b) Cómo está hoy en Control
- Todo está en Firestore. Lo que la empresa pediría a una base relacional, Control lo resuelve así:
  - **Historiales que solo crecen** (reglas).
  - **Transacciones** para el stock (SEGURIDAD.md, «Guardado seguro»).
  - **Reportes que se arman en el navegador** con todos los datos descargados.
- **Los problemas reales de escala no son «falta de SQL»:**
  1. **Fotos y firmas en base64 dentro de los documentos** (`vehiculos.js` línea 265, `firmaOk` línea 194). El límite es **1 MiB por documento** (confirmado). Además, cada lectura del documento baja las fotos. Con 5+5 fotos por viaje, esto se rompe primero.
  2. **Cada sesión escucha colecciones completas** (`app.js` líneas 259-268; `nube.js` línea 223 sin `limit` ni filtro, salvo «lo mío» para quien solo pide). `movimientos` (el kárdex) **crece todos los días** y se descarga entero a cada persona con ese nivel. Con 5.000-10.000 artículos y un año de movimientos, la primera carga se vuelve lenta y cara (ver el cálculo en el término 2).
- **Partes de Control que son relacionales por naturaleza:**
  - kárdex: artículo × bodega × movimiento;
  - compras con líneas y cotizaciones;
  - reportes por proyecto o centro de costo;
  - cruces con Helisa (cuentas, terceros);
  - auditoría.

### c) Qué se ganaría y qué se perdería

| Se ganaría con PostgreSQL | Se perdería (o costaría) |
|---|---|
| Consultas y reportes con SQL, más conexión directa a Power BI | **Tiempo real**: los avisos al instante de Firestore habría que rehacerlos |
| Transacciones y **llaves foráneas** (la base impide una línea de compra sin compra) | **Caché sin conexión** de Firestore, que importa en La Guajira |
| **Row Level Security** (permisos por fila, la versión de PostgreSQL de las reglas de Firestore) | **Las 265 pruebas de reglas** y el trabajo de medir las 1.000 expresiones: habría que reescribir la seguridad desde cero |
| Datos en un solo lugar, más fácil de respaldar y auditar | Reescribir unas **8.000 líneas de la app** (`inventario.js` sola tiene 2.479), las reglas y los Workers |
| | Un servidor más que administrar, o un proveedor más que pagar |

### d) Opciones gestionadas (precios de sus páginas oficiales)

| Opción | Plan gratis | Plan de pago (lo más pequeño) | Conexión desde Workers | Comentario |
|---|---|---|---|---|
| **Supabase** | 500 MB de base; **se pausa tras 1 semana sin uso** | Pro **desde US$ 25 al mes** (incluye US$ 10 de cómputo, 8 GB de disco). Recuperación a un punto en el tiempo: **US$ 100 al mes por 7 días** | Con Hyperdrive o con su API REST | Trae login, almacenamiento y Row Level Security |
| **Neon** | 1 GB por proyecto, 100 horas de cómputo por proyecto; se apaga tras 5 min sin uso | Launch: **US$ 0,106 por hora de cómputo**, **US$ 0,35 por GB al mes**, sin mínimo | Hyperdrive o su driver HTTP | Bueno para una copia de reportes que se usa poco |
| **Cloudflare D1** | 5 millones de filas leídas al día, 100.000 escritas al día, 5 GB | 25.000 millones de lecturas al mes incluidas; US$ 0,75 por GB al mes después de 5 GB | Nativo | **Ojo: D1 es SQLite, no PostgreSQL.** Sirve para tablas de reporte simples, pero no es Postgres |
| **Cloudflare Hyperdrive** | **100.000 consultas al día** | Consultas ilimitadas con Workers de pago (US$ 5 al mes) | — | No es una base: **acelera y reutiliza conexiones** desde Workers hacia cualquier Postgres (Supabase, Neon, Azure, Google Cloud) |
| **Google Cloud SQL (PostgreSQL)** | — | **«Desde US$ 9,37 al mes»**, según la página de precios de Data Connect. Depende de la región | Hyperdrive | Mismo proveedor que Firebase |
| **Firebase Data Connect** (usa Cloud SQL PostgreSQL) | 250.000 operaciones al mes; **prueba de 3 meses** de Cloud SQL (instancia pequeña) | **US$ 0,90 por millón de operaciones**, más Cloud SQL | SDK de Firebase | Se integra con Firebase Auth. Al terminar la prueba se paga Cloud SQL |
| **Azure Database for PostgreSQL** (Flexible, B1ms) | **Por confirmar** (no la vi en la página de servicios gratis) | Unos **US$ 12-14 al mes** solo de cómputo. **Estimado**: la página oficial no mostró el precio y la cifra es de un tercero (Bytebase) | Hyperdrive | Tendría sentido si todo se va a Microsoft |

**Otra opción para reportes, sin PostgreSQL:** la extensión oficial «Stream Firestore to BigQuery» copia las colecciones a BigQuery, el almacén de análisis de Google, y Power BI se conecta a BigQuery. Su precio y si conviene más que Postgres → **por confirmar**. La menciono porque evita escribir el código de copia. Para Helisa, lo más probable es que siga bastando un Excel, porque `excel.js` ya exporta. Preguntar en la entrevista qué formato importa Helisa (término 2).

**Power BI:** que esté incluido en Business Basic/Standard → **por confirmar**. Por lo general se necesita una licencia aparte para compartir reportes.

### e) Ruta de bajo riesgo (si los reportes de verdad lo piden)
1. **Primero, arreglar Firestore (no es PostgreSQL, pero es lo que más rinde):**
   - **fotos a R2** (o SharePoint), guardando en el documento solo el enlace: 12-20 h (estimado);
   - **leer por páginas o por bodega** en vez de colecciones completas: `movimientos` solo de los últimos 90 días, o al abrir el kárdex de un artículo (10-16 h, estimado).

   R2 cuesta **US$ 0,015 por GB al mes** (dato verificado del encargo). **Estimado:** 30 carros × 6 viajes × 10 fotos × 0,2 MB son unos 360 MB al día, o unos 11 GB al mes. Eso da unos US$ 0,16 el primer mes y unos US$ 2 al mes después de un año acumulando, si no se borra nada.
2. **Copia de solo lectura para reportes (30-50 h, estimado):**
   - un Worker con tarea programada (*cron*) cada noche lee lo que cambió en Firestore (compras, movimientos, artículos) y lo escribe en tablas de **Neon** o **Supabase** con Hyperdrive;
   - Power BI o un Excel se conectan a esa copia con un usuario **de solo lectura**;
   - **Firestore sigue siendo la fuente de verdad:** la app no cambia y las 265 pruebas siguen.
3. **Costo mensual de la copia (estimado con precios confirmados):**
   - Neon gratis, si cabe en 1 GB y 100 horas de cómputo; si no, unos pocos dólares con Launch;
   - Hyperdrive gratis (100.000 consultas al día);
   - Workers: los US$ 5 al mes, si ya se pagan por otra razón.
   - **Total: entre US$ 0 y unos US$ 10 al mes.**
   - Supabase gratis **se pausa** tras una semana sin uso, y no está claro si la copia nocturna cuenta como uso → por confirmar. Por eso prefiero Neon para esto.
4. **Datos personales:** la copia también es una base de datos personales. Debe ir en el inventario de bases (término 3), en una región decidida con jurídica y sin cédulas ni fotos si los reportes no las necesitan.

### f) Veredicto
- **Migrar Control a PostgreSQL: no conviene.** Se perderían el tiempo real, el trabajo sin conexión y las 265 pruebas, y habría que reescribir unas 8.000 líneas por un problema que hoy no existe. Las cifras de GEOCOL (500 personas, 10.000 artículos, 3.500 equipos) **caben bien en Firestore** si se arreglan las fotos y las lecturas completas.
- **Usar PostgreSQL como copia de solo lectura para reportes, Power BI o cruces con Helisa: hacerlo después**, solo si las entrevistas (término 2) muestran que Contabilidad o Gerencia necesitan reportes que el Excel no da.
- **Cuándo SÍ pensar en migrar de verdad:** si la empresa exige que todo viva en Microsoft (Azure); si aparecen reglas de negocio con muchos cruces que no caben en las 1.000 expresiones; o si el costo de lecturas de Firestore pasa de forma sostenida lo que costaría un Postgres pequeño. Hoy no se da ninguno.

### g) Fuentes
- Supabase, precios: https://supabase.com/pricing (confirmado)
- Neon, precios: https://neon.com/pricing (confirmado)
- Workers, D1 y Hyperdrive, precios: https://developers.cloudflare.com/workers/platform/pricing/ (confirmado)
- Hyperdrive (Postgres y MySQL; disponible en los planes Free y de pago): https://developers.cloudflare.com/hyperdrive/ (confirmado)
- Data Connect, precios (250.000 operaciones, US$ 0,90 por millón, prueba de 3 meses, Cloud SQL desde US$ 9,37): https://firebase.google.com/docs/data-connect/pricing (confirmado)
- Cloud SQL, precios: https://cloud.google.com/sql/pricing (la página no cargó completa; por confirmar)
- Azure PostgreSQL Flexible, precios: https://azure.microsoft.com/en-us/pricing/details/postgresql/flexible-server/ (la página no mostró las cifras). Tercero: https://www.bytebase.com/dbcost/azure-flexible/instance/B1ms/ (estimado)
- Límite de 1 MiB por documento: https://firebase.google.com/docs/firestore/quotas (confirmado)
- Firestore, plan gratis (50.000 lecturas al día): https://firebase.google.com/pricing (confirmado)

---

## Orden recomendado de trabajo

1. **Análisis de requerimientos** (término 2), unas 2-3 semanas a tu ritmo:
   - entrevistas con las preguntas del punto (iii);
   - issues con la plantilla;
   - RNF definidos (sin señal, tiempos, respaldo).
2. **Cumplimiento** (término 3), en paralelo:
   - llevar a jurídica la lista: política, autorización, RNBD, región, retención, plan de incidentes, actas firmadas;
   - **decidir lo de Gemini**: plan de pago con «sí», o apagar el agente con datos reales.
3. **Crear la copia privada**, con cuentas a nombre de la empresa, **región escogida con jurídica** y **dominio propio** (términos 3 y 6).
4. **Contraseñas** (término 4): política en modo Require, apagar personas de prueba en código y reglas, Entra ID con `tenant` o TOTP para Dirección.
5. **Rate limit y App Check** (términos 5 y 6): mover el límite antes de leer Firestore, binding de 60 s, orígenes en variable, `X-Firebase-AppCheck`.
6. **Fotos fuera de los documentos y lecturas por páginas** (lo que prepara el crecimiento; término 7, paso 1).
7. **Plantillas de rol** (término 1, etapa 1), cuando las entrevistas digan qué cargos hay.
8. **Copia para reportes en PostgreSQL** (término 7, paso 2), solo si Contabilidad o Gerencia la piden.

**Nada de esto gasta plata sin tu «sí»**, salvo lo que tú y la empresa aprueben: Blaze, Workers de pago, Gemini de pago, Neon.

---

## Lo que no pude verificar
- **Páginas oficiales caídas o incompletas:**
  - La Secretaría del Senado y Función Pública dieron **error 503**. Leí las normas en el normograma de la Cancillería.
  - Las páginas de precios de **Identity Platform** y **Cloud SQL** no cargaron completas. Usé la de precios de Firebase y la de Data Connect.
  - **Azure** no mostró el precio de B1ms.
- **Colombia:**
  - si el umbral del RNBD (100.000 UVT, Decreto 090 de 2018) sigue igual en 2026;
  - el valor de la UVT de 2026 y los activos de GEOCOL;
  - la lista vigente de países «adecuados» en la Circular Única de la SIC;
  - el plazo exacto de 15 días hábiles para reportar incidentes, y desde cuándo corre;
  - la vigencia del art. 25 del Decreto 1377 (contrato de transmisión, «no compilado»);
  - si la firma dibujada es dato biométrico.
- **Comunidades indígenas:** no encontré una norma de datos personales **específica** para comunidades étnicas, más allá del art. 5 de la Ley 1581 y la consulta previa (Convenio 169 / Ley 21 de 1991). La sentencia C-748 de 2011 la vi citada, no la leí.
- **Ley 527 de 1999:** no logré extraer su texto. Me apoyé en el Decreto 2364 de 2012, que la reglamenta.
- **Precios sin publicar o no encontrados:**
  - el binding de Rate Limiting de Workers;
  - el cupo gratis de reCAPTCHA Enterprise para App Check;
  - el precio de Gemini de pago y el cupo gratis exacto de cada modelo (la página de límites no traía los modelos *flash-lite*);
  - las tarifas de SMS;
  - la extensión de Firestore a BigQuery.
- **Comportamientos por confirmar con una prueba:**
  - cuánto tarda en llegar un cambio de custom claims (se dice 1 hora);
  - si las reglas del WAF aplican en `*.workers.dev`;
  - si el PUT a `uploadUrl` de Graph necesita `Authorization` desde el navegador;
  - si Supabase gratis cuenta una copia nocturna como «uso»;
  - si Firestore cobra todo otra vez cuando un oyente se reconecta después de 30 minutos.
- **Microsoft 365:** si Business Basic/Standard incluyen el MFA que se necesita (valores predeterminados de seguridad o acceso condicional) y Power BI para compartir reportes.
- **Fuentes que no abrí:** ISO/IEC/IEEE 29148, la página de MoSCoW y la de WCAG 2.2 las cito como referencia, sin haberlas abierto en esta sesión.
- **Cifras propias:** las de costo de lecturas, volumen de fotos y evaluaciones de App Check son **estimados míos** con supuestos (fotos de 0,2 MB, 30 carros, 6 viajes al día). Hay que recalcularlas con los datos reales de las entrevistas.
