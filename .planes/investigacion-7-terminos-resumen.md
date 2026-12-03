# Investigación de 7 términos para Control: resumen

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

## Qué dice cada término (en el orden recomendado)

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

### f) Veredicto
**Hacerlo ahora**, primero que todo. Es barato y decide casi todo lo demás: qué roles hacen falta, qué datos se guardan, qué tan importante es trabajar sin señal y si se necesitan reportes en PostgreSQL.


## 3. Requisitos de cumplimiento (compliance)
### a) Qué es
**Compliance** (cumplimiento) es asegurarse de que la app y la empresa siguen las leyes que les aplican. En Colombia, la principal para Control es la de **protección de datos personales**, también llamada *habeas data*: el derecho de cada persona a saber, corregir y pedir que se borren sus datos.

Ejemplo de la vida diaria: si le das tu cédula al vigilante de un edificio, el edificio debe decirte para qué la anota, no puede venderla y debe borrarla cuando ya no la necesite.

### f) Veredicto
**Hacerlo ahora**, al menos la parte de jurídica y el plan. **Ningún dato real entra a Control sin:**
- política;
- autorización;
- región decidida;
- cuentas a nombre de la empresa;
- Gemini fuera del plan gratis.


## 4. Contraseñas encriptadas
### a) Qué es
Hay que separar dos cosas que se suelen confundir:
- **Encriptar (cifrar):** esconder un dato con una llave. **Con la llave se puede volver a leer.** Si alguien roba las claves cifradas y también la llave, ve todas las claves.
- **Hash con sal:** pasar la clave por una «licuadora» matemática que no tiene reversa. La **sal** es un dato al azar, distinto para cada persona, que se mezcla antes. Así, dos personas con la misma clave quedan con resultados distintos. Para entrar, se licúa otra vez lo que la persona escribe y se compara.

Ejemplo de la vida diaria: cifrar es guardar la clave en una caja fuerte (con la llave, se abre). El hash es como la huella que deja un zapato en barro: sirve para comprobar que es el mismo zapato, pero con la huella no se fabrica el zapato.

**Para guardar contraseñas se usa hash con sal, nunca cifrado** (OWASP, confirmado).

### f) Veredicto
**Hacerlo ahora** en la copia real: política en la consola, apagar las personas de prueba y decidir Entra ID o TOTP para Dirección. **No** programar cifrado propio.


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

### f) Veredicto
**Hacerlo antes del paso a real**: pasos 1, 2 y 6, y App Check. El Durable Object, **después**, si el agente se abre a más gente. Las reglas del WAF por IP: **así no**, porque la gente con datos móviles comparte IP. Mejor contar por uid dentro del Worker.


## 1. Roles dinámicos y permisos dinámicos
### a) Qué es
- **Rol:** un «cargo dentro de la app» que trae un paquete de permisos (por ejemplo, Bodega puede recibir compras).
- **Roles fijos:** los paquetes están escritos en el código. Para crear o cambiar uno hay que programar y volver a publicar.
- **Roles dinámicos:** los paquetes se guardan como datos y la Jefe los crea o edita desde una pantalla.

Ejemplo de la vida diaria: en un colegio, los cargos «rector» y «profesor» son fijos. Pero el coordinador puede decidir, con una planilla, que la profesora de química también abra el laboratorio. Él cambia la planilla, no el reglamento.

### f) Veredicto
**Hacerlo después**, en la etapa 1, cuando el análisis de requerimientos confirme qué cargos reales existen. Roles 100 % dinámicos (opción A o B): **así no**. Mejor plantillas copiadas al perfil, porque mantienen las reglas simples, las 265 pruebas y la pausa inmediata.


## 6. CORS
### a) Qué es
**CORS** (Cross-Origin Resource Sharing, «compartir recursos entre orígenes») es la regla con la que **el navegador** decide si una página de un sitio puede leer la respuesta de otro sitio.
- El **origen** es la combinación de protocolo, dominio y puerto, por ejemplo `https://algo.github.io`. **La ruta (`/demo-app-control/`) no cuenta.**
- El servidor responde con `Access-Control-Allow-Origin: <origen permitido>`. Si el origen de la página no está ahí, el navegador no le deja leer la respuesta.
- **Solicitud previa (preflight):** antes de un POST con `Content-Type: application/json` o con el encabezado `Authorization`, el navegador pregunta primero con un `OPTIONS`: «¿me dejas hacer POST con estos encabezados?». Solo si le dicen que sí, manda la petición de verdad (MDN, confirmado).
- **`*` (cualquier origen)** no se permite junto con credenciales (cookies). MDN dice que el servidor *«must not specify the "*" wildcard»* en ese caso (confirmado). Aun sin cookies, `*` deja que **cualquier página** use tu servicio desde el navegador de una víctima.
- **Muy importante:** CORS **solo lo cumplen los navegadores**. Un programa como `curl` o un script puede llamar al Worker y poner el `Origin` que quiera. **CORS no reemplaza revisar el token.**

Ejemplo de la vida diaria: el portero de un conjunto (el navegador) solo deja entrar a los domicilios que el apartamento autorizó por citófono. Pero alguien que se salta la reja (curl) no pasa por el portero. Por eso la puerta del apartamento también tiene llave (el token).

### f) Veredicto
**Hacerlo en el paso a real.** Hoy está bien hecho para una demo. Lo urgente es **no usar el origen compartido de GitHub Pages para la app con datos reales**.


## 7. PostgreSQL
### a) Qué es
- **Base de datos relacional:** guarda la información en **tablas** con filas y columnas, como hojas de Excel, conectadas entre sí por **llaves**. Por ejemplo, cada línea de compra apunta a su compra y a su artículo. Se consulta con **SQL**, un lenguaje para preguntar: «suma lo comprado por proyecto en noviembre».
- **PostgreSQL:** la base relacional de código abierto más usada. Es gratis y la ofrecen muchos proveedores.
- **Firestore** (lo que usa Control): es **NoSQL de documentos**. Cada registro es un «documento» suelto, como una ficha, agrupado en colecciones. Es muy bueno para **tiempo real** y para trabajar sin conexión. Es más débil para cruzar y sumar mucha información.

Ejemplo de la vida diaria: Firestore es un archivador de fichas que te avisa al instante cuando alguien cambia una. PostgreSQL es un libro contable con columnas fijas donde es fácil sumar y cruzar, pero no te avisa solo.

### f) Veredicto
- **Migrar Control a PostgreSQL: no conviene.** Se perderían el tiempo real, el trabajo sin conexión y las 265 pruebas, y habría que reescribir unas 8.000 líneas por un problema que hoy no existe. Las cifras de GEOCOL (500 personas, 10.000 artículos, 3.500 equipos) **caben bien en Firestore** si se arreglan las fotos y las lecturas completas.
- **Usar PostgreSQL como copia de solo lectura para reportes, Power BI o cruces con Helisa: hacerlo después**, solo si las entrevistas (término 2) muestran que Contabilidad o Gerencia necesitan reportes que el Excel no da.
- **Cuándo SÍ pensar en migrar de verdad:** si la empresa exige que todo viva en Microsoft (Azure); si aparecen reglas de negocio con muchos cruces que no caben en las 1.000 expresiones; o si el costo de lecturas de Firestore pasa de forma sostenida lo que costaría un Postgres pequeño. Hoy no se da ninguno.


---

## Dónde está el detalle

El **informe completo** (`investigacion-7-terminos-completa.pdf`) trae, para cada término: cómo está hoy en Control con los archivos y las líneas, en qué serviría, **cómo implementarlo paso a paso**, el esfuerzo, los riesgos y las fuentes. Incluye además el modelo de datos de los roles, la plantilla de requisitos con un ejemplo de Compras, las 15 a 20 preguntas de entrevista, la tabla de la Ley 1581 y los pasos para el límite de uso y CORS.