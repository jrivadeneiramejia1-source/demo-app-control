# Plan: Informes para la reunión de los miércoles y base de datos más fácil de llenar (demo-app-control)

Pedido de Jeiler (8-dic-2026). La empresa hace una reunión todos los miércoles. Cada coordinador presenta su parte: qué se movió, qué no, qué falta y qué convendría agregar. Quienes coordinan (Transporte, Bodega, Compras, Coordinadora de compras, Equipos y Soporte) y quienes ven todo (Gerentes y Jefe) necesitan **bajar un informe ya hecho**, para no armarlo a mano. También deben poder **bajar la base de datos** y que llenarla en Excel sea **más interactivo**.

Decisiones de Jeiler:
- Formato: **PDF y Excel**.
- Semana: **de miércoles a martes**. También mensual, últimos 3 meses y fechas a escoger.
- **Carolina Castillo (Jefe) se queda igual**: es la cuenta de ejemplo que ve todo y baja todos los informes.
- Lo ejecuta Gemini; Claude planea y revisa.

Ideas tomadas de plantillas de informe semanal (ClickUp, Template.net, Visme, MangoApps) y de los indicadores de flota de Geotab y Michelin:
- una página de resumen arriba;
- cifras clave con comparación frente al período anterior y un semáforo (bien / ojo / mal);
- lo hecho, lo pendiente y los bloqueos;
- recomendaciones;
- un espacio para los acuerdos de la reunión;
- el detalle en un anexo.

Indicadores de flota que se usan: uso de los carros, km recorridos, combustible, novedades o averías y documentos al día.

## 1. Quién ve el botón «Informe»
El botón «Informe» va en cada módulo, junto a «Descargar base de datos». La sede se respeta como siempre: quien ve solo su sede saca el informe solo de su sede.

| Módulo | Niveles con informe |
|---|---|
| Vehículos | `autoriza` (Transporte), `jefe`, `gerente` |
| Inventario | `bodega`, `coordina`, `compra`, `finanzas`, `jefe`, `gerente` |
| Equipos | `encargado`, `soporte`, `jefe`, `gerente` |
| Reuniones | `jefe`, `gerente` y quien puede crear o programar reuniones en `reuniones.js` (mirar la función que ya decide eso) |
| **Informe general** (todas las áreas) | `jefe` y `gerente`. Va en **Inicio**: una tarjeta «Informe para la reunión del miércoles» |

Conductor, colaborador y «Pide material» no ven el botón.

## 2. La ventana «Informe»
Se usa la misma hoja o ventana de la app que ya existe (seguir `DESIGN.md`). Tiene tres partes.

**Período.** Chips:
- **«Semana de la reunión»** (por defecto). El día y la hora se calculan en hora de Colombia (`America/Bogota`):
  - si hoy es miércoles, toma del miércoles anterior al martes de ayer;
  - si no, toma del último miércoles hasta hoy, con la marca «(semana en curso, hasta hoy)».
- **«Semana anterior»**.
- **«Este mes»** y **«Mes anterior»**.
- **«Últimos 3 meses»**.
- **«Escoger fechas»**: dos campos de fecha, desde y hasta.

**Sede.** Chips «Todas · Bogotá · Riohacha · Guamal», solo para quien ve las 3 sedes en ese módulo. Bodega puede escoger bodega.

**Botones:**
- **«Ver informe»** (principal): lo muestra en pantalla.
- **«Descargar PDF»**: abre la impresión con estilos de impresión A4 y la nota «En el teléfono: Compartir o Imprimir → Guardar como PDF». No se agregan librerías nuevas. Se usa `window.print()` con `@media print`, como ya se hace con las actas.
- **«Descargar Excel»**: usa `window.Excel.descargar`, de `excel.js`.

**Comparación.** El período anterior tiene la misma duración y va justo antes.

## 3. Cómo es el informe (igual para todos los módulos)
El motor común va en un archivo nuevo, `informes.js` (`window.Informes`). Cada módulo solo le pasa sus datos y reglas.

1. **Encabezado:**
   - logo (`iconos/logo-empresa.png`);
   - título, por ejemplo «Informe semanal de Vehículos · Sede Riohacha»;
   - período, por ejemplo «Del miércoles 2 al martes 8 de diciembre de 2026»;
   - «Preparado por: nombre (cargo)»;
   - fecha y hora en que se sacó;
   - la etiqueta «Datos de ejemplo».
2. **Resumen en 3 a 5 frases**, armado por reglas, en español sencillo. Ejemplo: «Esta semana hubo 12 salidas, 3 más que la semana anterior. Siguen abiertas 2 novedades. El SOAT del DEF 456 vence en 9 días.»
3. **Cifras clave**: de 4 a 8 tarjetas. Cada una lleva:
   - el valor;
   - la flecha ▲ o ▼ con el cambio frente al período anterior;
   - un semáforo de color (verde = bien, naranja = ojo, rojo = mal). En algunas cifras subir es malo, por ejemplo novedades o agotados.
4. **Gráficas sencillas en SVG**, hechas con código, sin librerías: barras por día de la semana, por sede o por estado. Deben verse bien impresas y en tema oscuro.
5. **Lo que se hizo**: lista corta de lo que pasó en el período.
6. **Pendiente y alertas**, en rojo o naranja: lo que vence, lo que está sin resolver y lo agotado.
7. **Recomendaciones automáticas**, por reglas, de 3 a 6. Ejemplo: «Programar el mantenimiento del ABC 123: pasó 5.000 km desde el último». Cada una dice por qué.
8. **Para la reunión**:
   - temas para decidir, sacados de las alertas;
   - un cuadro **«Acuerdos de la reunión»** con líneas en blanco para escribir a mano en el PDF.
9. **Anexo**: tabla con el detalle del período, como máximo 40 filas en el PDF. El Excel lleva todo.
10. **Pie**: «Generado con Control · datos de ejemplo». En la impresión, cada área empieza en una página nueva.

**El Excel** tiene estas hojas:
- «Resumen»: cifras, período anterior, cambio y semáforo con `resaltar`;
- «Alertas y recomendaciones»;
- una hoja de detalle por cada tipo de registro.

Se usa el mismo formato de `excel.js`.

## 4. Qué mide cada área
Usar solo datos que ya existen en la app. Si un dato no existe, no inventarlo: omitir la cifra.

- **Vehículos:**
  - carros por estado;
  - salidas y llegadas;
  - km recorridos;
  - uso de los carros (% de días con salida);
  - tanqueos (galones y $);
  - novedades nuevas, resueltas y abiertas, con el tiempo promedio para resolverlas;
  - reservas pedidas, aprobadas y rechazadas;
  - revisiones con fallas críticas («no debía salir»);
  - documentos que vencen en los próximos 30 días;
  - km por conductor;
  - una columna por sede.
- **Inventario:**
  - artículos agotados y bajos;
  - entradas y salidas, en cantidad y en $;
  - pedidos de material: llegados, entregados, rechazados y tiempo de respuesta;
  - compras: pedidas, autorizadas, recibidas, sin autorización, $ total y $ por categoría;
  - traslados entre bodegas;
  - conteos y diferencias;
  - valor del inventario por bodega;
  - los 5 artículos más pedidos.
- **Equipos:**
  - equipos por estado y por tipo;
  - actas de entrega y devolución;
  - mantenimientos y backups hechos y pendientes;
  - tareas hechas y vencidas;
  - garantías por vencer;
  - bajas pedidas y aprobadas;
  - una columna por sede.
- **Reuniones:**
  - reuniones hechas y programadas;
  - comunidades;
  - actas o listas firmadas subidas;
  - necesidades (carros, refrigerios, compras) cumplidas y pendientes;
  - las próximas reuniones de la semana siguiente.
- **General** (Gerente y Jefe):
  - un índice;
  - por cada área, una página con sus cifras clave, sus 3 alertas principales y sus recomendaciones;
  - al final, «Temas para la reunión», que junta todas las áreas.

## 5. Base de datos más fácil de llenar (`excel-bd.js` y `excel.js`)
- **Quién la baja:** «Descargar base de datos» lo ven también quienes tienen informe aunque no puedan subir (Gerente, por ejemplo). «Subir Excel» sigue solo para quien puede cambiar.
- **Ayuda dentro de la celda:** al tocar un título o una celda sale un mensaje (`prompt` de la validación de ExcelJS), por ejemplo «Escoge de la lista» o «Solo números enteros, sin puntos». El error también sale en español.
- **Columna «¿Lista?»**, gris y con fórmula:
  - dice «Lista» o «Falta: Placa, Sede»;
  - si falta algo, la fila se pinta de amarillo con formato condicional;
  - las fechas vencidas salen en rojo.
- **Hoja «Instrucciones»** con 3 pasos y colores: 1) llenar o cambiar, 2) guardar, 3) «Subir Excel» en la app y revisar la vista previa. Cada color tiene su significado.
- **Hoja «Resumen» con fórmulas** (`CONTAR.SI`, que en el archivo es `COUNTIF`), que se actualiza sola al llenar. Ejemplo: cuántos carros hay por estado y por sede.
- **Fechas:** validación de fecha (no deja escribir texto) y formato dd/mm/aaaa.
- **No bloquear la hoja con contraseña.** Las columnas grises siguen siendo «solo para mirar» y la subida las ignora.
- Todo debe seguir subiendo bien con lo que ya existe (`ExcelBD.entender`). La columna «¿Lista?» se ignora al subir.

## 6. Datos de ejemplo
- Revisar que la «Semana de la reunión» y la semana anterior tengan datos suficientes en los 4 módulos, para que el informe se vea completo: salidas, tanqueos, novedades, pedidos, compras, actas, tareas y reuniones en los últimos 14 días y repartidos en las 3 sedes.
- Si hay que agregar, subir `DatosDemo.VERSION` de 28 a 29 y ajustar los conteos de las pruebas.
- Todo debe ser inventado; los correos van con `@example.com`.

## 7. Fases (cada una con su propia tarea y una conversación nueva de Gemini)
- **Fase A:**
  - motor `informes.js`;
  - ventana «Informe»;
  - períodos, estilos de impresión y Excel;
  - **el informe de Vehículos completo**, que sirve de modelo;
  - pruebas.
- **Fase B:**
  - informes de Inventario, Equipos y Reuniones;
  - el **informe general** en Inicio para Gerente y Jefe;
  - datos de ejemplo, si hace falta;
  - pruebas.
- **Fase C:**
  - base de datos más interactiva (sección 5);
  - guía (`GUIA-DE-LA-APP.md`, nueva sección «Informes para la reunión») y `SIGUIENTE.md`;
  - pruebas.

## 8. Pruebas (cada fase)
- `npm run lint` debe dar 0.
- `node pruebas/prueba.mjs` debe pasar entero, con `CHROME` si hace falta. Agregar secciones nuevas que comprueben:
  - quién ve el botón y quién no (por ejemplo, Ana de Transporte en Riohacha sí; Hernán, conductor, no);
  - que el informe de Ana solo trae Riohacha;
  - que el de Wilson trae las 3 sedes;
  - que los períodos calculan bien los días: un miércoles y un jueves fingidos, con hora de Colombia;
  - que «Descargar Excel» baja un .xlsx con las hojas esperadas;
  - que la vista de impresión no muestra la barra de la app;
  - que no hay errores de consola ni salidas a internet.
- Las reglas de Firebase **no cambian** (el informe solo lee). Si alguna fase toca `firestore.rules`, parar y avisar.
- Capturas en `capturas/`, con nombres que empiecen por `70-` en adelante: informe en pantalla, impresión y ventana de período. El tema oscuro y el ancho de 360 px deben verse bien.

## 9. No hacer
- No agregar librerías ni instalar nada. No usar CDN.
- No cambiar `firestore.rules`, Workers ni `avisos/`.
- No inventar datos que la app no tiene. No escribir nada en Firebase desde un informe.
- No hacer commit, push ni cambiar de rama: eso lo hace Claude.
- No borrar archivos. No poner datos reales ni claves.
