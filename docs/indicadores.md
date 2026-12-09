# Indicadores de los informes (reunión del miércoles)

Este documento explica **cada cifra** de los informes de Control en español simple, de dónde sale, qué filtros aplica y si corresponde a un valor **del período** o a una foto **a hoy**.

## Reglas comunes a todas las áreas

- **Hora de Colombia (`America/Bogota`, UTC-5 todo el año):** todas las fechas con hora se convierten a día calendario de Colombia antes de decidir si entran en el período. Una fecha vacía o inválida nunca se asume como «hoy».
- **Cifras «del período»:** miden lo que pasó entre la fecha inicial y la final elegidas. Se comparan contra el período inmediatamente anterior de igual duración y muestran flecha `▲` / `▼` (o `=`). Si el período anterior fue `0`, no se divide por cero: se muestra el cambio absoluto y la nota «(no hubo datos en el período anterior)». Si un porcentaje tiene denominador `0`, se muestra `—`.
- **Cifras «a hoy»:** muestran la foto actual al momento de sacar el informe. Llevan `(hoy)` en el título y **no llevan flecha `▲`/`▼`** porque no existe foto histórica del período anterior.
- **Filtro de sede o bodega:** se aplica por igual en todas las cifras, gráficas, alertas, recomendaciones, anexo y hojas de Excel. Si la persona solo tiene acceso a una sede, el informe siempre se limita a esa sede.

---

## 1. Vehículos (`vehiculos.js`)

Fuente: colecciones `vehiculos`, `entregas`, `tanqueos`, `novedades` y `reservas`, filtradas a los carros de la sede elegida (`sede`).

| Indicador | Qué significa en palabras simples | Cómo se calcula (fuente y filtros) | Tipo |
|---|---|---|---|
| **Salidas de carros** | Cantidad de viajes iniciados en el período. | Registros en `entregas` con `tipo === 'salida'` de carros de la sede cuya fecha (hora Colombia) cae en el período. El detalle cuenta llegadas del período y salidas sin llegada. | Del período |
| **Kilómetros recorridos** | Suma de kilómetros recorridos en los viajes cerrados del período. | Suma de `max(0, llegada.km - salida.km)` en los viajes iniciados en el período que ya tienen llegada registrada. | Del período |
| **Uso de flota** | De cada 100 días-carro disponibles en el período, cuántos tuvieron al menos una salida. | `round((pares únicos carro + día con salida) / (carros de la sede × días del período) × 100)`. Si no hay carros, devuelve `—`. | Del período |
| **Costo total de los carros** | Suma de todo lo gastado en los carros de la sede durante el período. Coincide con la pantalla Resumen para «Este mes». | Para cada carro de la sede: `tanqueos.valor` + `novedades.costo` (solo de carros de la sede, sin novedades sin carro) + `mttos[].hechos[].costo` con fecha (hora Colombia) dentro del período. | Del período |
| **Novedades del período** | Reportes de daños o novedades de carros creados durante el período. | Registros en `novedades` ligados a carros de la sede cuya `fecha` cae en el período (novedades sin carro van aparte, igual que en Resumen). El detalle muestra resueltas del período, abiertas hoy y promedio de días de cierre. | Del período |
| **Reservas del período** | Solicitudes de carro para viajes fuera de reuniones pedidas en el período. | Registros en `reservas` de la sede cuya fecha de solicitud (`en || fecha`) cae en el período, desglosados en aprobadas, rechazadas y por aprobar. | Del período |
| **Fallas críticas de revisión** | Revisiones del período donde falló un punto crítico (frenos, llantas, luces o dirección, «no debía salir»). | Novedades de revisión preoperacional (`PREFIJO_REV`) con fecha en el período + salidas/llegadas del período con algún punto crítico en `false`. Las fallas críticas abiertas de períodos anteriores se muestran aparte en Alertas. | Del período |
| **Documentos por vencer o vencidos (hoy)** | Documentos (SOAT y técnico-mecánica) que hoy están vencidos, sin fecha o vencen en los próximos 30 días. | Conteo sobre `soat` y `tecno` de cada carro de la sede con `estDoc !== 'ok'` (vencido, sin fecha o ≤ 30 días desde hoy). | A hoy |

---

## 2. Inventario (`inventario.js`)

Fuente: colecciones `articulos`, `movimientos`, `solicitudes` y `compras`, filtradas por bodega (`Todas`, `Riohacha`, `Guamal` o `Bogotá`) y por las secciones marcadas en «Qué incluir» (Bodega, Compras, Pedidos de material).

| Indicador | Qué significa en palabras simples | Cómo se calcula (fuente y filtros) | Tipo |
|---|---|---|---|
| **Artículos agotados y bajos (hoy)** | Artículos que hoy tienen 0 unidades o están en o por debajo de su mínimo. | Artículos de la bodega filtrada con `cantidad <= 0` (agotado) o `0 < cantidad <= minimo` (bajo del mínimo). | A hoy |
| **Valor en bodega (hoy)** | Valor total en pesos de las existencias actuales en estanterías. Coincide con la pantalla Resumen. | Suma de `cantidad × costo` de los artículos de la bodega filtrada. | A hoy |
| **Entradas a bodega** | Valor en pesos y unidades que entraron a bodega en el período, sin traslados. | `movimientos` de la bodega filtrada con `tipo === 'entrada'` y `motivo !== 'traslado'` y fecha en el período. Valor: `m.valor ?? abs(m.cantidad) × articulo.costo`. | Del período |
| **Salidas de bodega** | Consumo real salido de bodega en el período (entregas y daños; excluye traslados). Coincide con la pantalla Resumen para «Este mes». | `movimientos` de la bodega filtrada con `tipo === 'salida'` y `motivo !== 'traslado'` y fecha en el período. Valor: `m.valor ?? abs(m.cantidad) × articulo.costo`. | Del período |
| **Pedidos de material** | Solicitudes de material recibidas por bodega durante el período. | `solicitudes` cuya bodega pedida o bodega que surtió coincide con el filtro y `fecha` cae en el período. El detalle incluye entregados, rechazados, pendientes hoy y días promedio de respuesta. | Del período |
| **Compras del período** | Dinero ejecutado en compras durante el período. Coincide con la pantalla Resumen para «Este mes». | `compras` con estado en `['comprado', 'recibido', 'sin-autorizar']`, `fechaCompra` dentro del período y bodega real coincidente (`bodegasRealesCompra`). Valor: `valorCompraEn(c, bod)` basado en `valorReal || valorAprox`. | Del período |
| **Compras sin autorizar** | Compras pagadas sin aprobación previa registradas en el período. | `compras` con `estado === 'sin-autorizar'`, bodega real coincidente y fecha (`fechaCompra || fechaPedido`) en el período. El detalle indica cuántas siguen sin revisar hoy. | Del período |
| **Traslados y conteos** | Cantidad de traslados entre bodegas y ajustes por conteo físico hechos en el período. | Traslados únicos (agrupados por `trasladoId` para no contar doble salida y entrada) + `movimientos` con `motivo === 'conteo'` en el período. | Del período |

---

## 3. Equipos (`equipos.js`)

Fuente: colecciones `equipos`, `hojas` (actas) y `tareasEq` (agenda), filtradas por sede (`sede`). Los equipos dados de baja (`estado === 'baja'`) siempre quedan fuera de las cifras activas.

| Indicador | Qué significa en palabras simples | Cómo se calcula (fuente y filtros) | Tipo |
|---|---|---|---|
| **Actas del período** | Entregas y devoluciones de equipos registradas con acta durante el período, más las que faltan por revisar hoy. | Actas de `hojas` de la sede con `fecha` en el período (entregas) + elementos de `hojas[].devoluciones` con `fecha` en el período (devoluciones); detalle incluye pendientes de revisión y con problema hoy. | Del período |
| **Mantenimientos hechos** | Mantenimientos anotados en la hoja de vida de los equipos en el período. | Pasos en `equipos[].historial` con `tipo === 'mantenimiento'` y `fecha` en el período. | Del período |
| **Backups hechos** | Copias de respaldo registradas en los equipos durante el período, junto con los equipos con datos sin backup reciente. | Pasos en `equipos[].historial` con `tipo === 'backup'` y `fecha` en el período. El detalle indica equipos en Recibidos sin backup y equipos con información (portátiles, tabletas, celulares y discos) con `ultimoBackup` vacío o > 90 días. | Del período |
| **Tareas de agenda hechas** | Tareas programadas (mantenimiento, backup o revisión) cerradas en el período. | Registros en `tareasEq` de la sede con `estado === 'hecha'` y `hechaEn || fecha` en el período. | Del período |
| **Equipos en Recibidos (hoy)** | Equipos devueltos que hoy esperan mantenimiento y backup antes de volver a bodega (dentro del total de activos hoy). | `equipos` de la sede con `estado === 'recibido'`. El detalle informa cuántos esperan mantenimiento o backup y el desglose completo de equipos activos (asignados y en bodega; los `de baja` quedan fuera). | A hoy |
| **Sin mantenimiento > 6 meses (hoy)** | Equipos activos que llevan más de 180 días (6 meses) sin mantenimiento registrado. | `equipos` activos de la sede con `ultimoMtto` vacío o anterior a 180 días desde hoy. El detalle también resume equipos con información sin backup en los últimos 90 días. | A hoy |
| **Garantías ≤ 90 días (hoy)** | Equipos activos cuya garantía vence entre hoy y los próximos 90 días. | `equipos` activos de la sede donde `0 <= diasHasta(garantiaHasta) <= 90`. El detalle destaca cuántas vencen en 30 días o menos y cuál es la más próxima. | A hoy |
| **Tareas atrasadas (hoy)** | Tareas de agenda cuya fecha programada ya pasó y siguen pendientes hoy. | `tareasEq` de la sede con `estado === 'pendiente'` y `fecha < hoyCol`. El detalle también informa cuántas solicitudes de baja esperan aprobación de la Jefe. | A hoy |

---

## 4. Reuniones (`reuniones.js`)

Fuente: colecciones `reuniones` y `necesidades`. Este módulo es general (no tiene filtro de sede).

| Indicador | Qué significa en palabras simples | Cómo se calcula (fuente y filtros) | Tipo |
|---|---|---|---|
| **Reuniones realizadas** | Reuniones con comunidades marcadas como realizadas con fecha dentro del período. Coincide con Resumen para «Este mes». | `reuniones` con `estado === 'realizada'` y `fecha` en el período. El detalle muestra el total de asistentes de sus actas, o «Sin actas registradas» si no hubo actas en el período. | Del período |
| **Comunidades con reunión** | Comunidades distintas que tuvieron al menos una reunión no cancelada en el período. | Valores únicos de `comunidad` en `reuniones` con `estado !== 'cancelada'` y `fecha` en el período. | Del período |
| **Actas registradas** | Reuniones realizadas del período que ya tienen su acta subida en la app. | Reuniones realizadas del período cuya necesidad `tipo === 'acta'` está en `estado === 'listo'`. El detalle separa cuántas traen foto de lista firmada. | Del período |
| **Necesidades cumplidas** | Tareas (carros, comida, logística, asistencia, viajes, actas) completadas en las reuniones del período. | `necesidades` de reuniones del período (excluyendo canceladas y viajes reemplazados con `no-va`) en estado cumplido (`HECHO`). Si el período no tuvo necesidades, el porcentaje muestra `—` en vez de `100 %`. | Del período |
| **Reuniones próximas (hoy)** | Reuniones activas programadas después de hoy. Coincide con Resumen. | `reuniones` con estado activo (`pendiente` o `reprogramada`) y `fecha > hoyCol`. El detalle indica cuántas caen en los próximos 7 días. | A hoy |
| **Actas faltantes (hoy)** | Reuniones activas cuya fecha ya pasó (o es hoy) y todavía no tienen acta subida. Coincide con Resumen. | `reuniones` activas con `fecha <= hoyCol` sin necesidad `acta` en estado `listo`. | A hoy |

---

## 5. Informe semanal de coordinadores y TI (`semanal.js`)

Fuente: colección `informesSemanales`, filtrada por la semana de la reunión (`semanaIni`, miércoles a martes en hora de Colombia) o por el rango elegido en el informe general.

| Indicador | Qué significa en palabras simples | Cómo se calcula (fuente y filtros) | Tipo |
|---|---|---|---|
| **Informes enviados** | Coordinadores y TI que ya enviaron su informe semanal en el período. | Documentos de `informesSemanales` con `estado === 'enviado'` cuya `semanaIni` corresponde al período. Los borradores nunca se muestran ni se cuentan como enviados. | Del período |
| **Falta por enviar (hoy)** | Personas con la función «Da informe en la reunión del miércoles» que aún no enviaron su informe de esa semana. | Personas activas con `informeSemanal` sin documento `enviado` para la semana del informe (indica «tiene borrador» sin mostrar el contenido, o «sin empezar»). | A hoy |
| **Problemas reportados** | Informes enviados que reportaron bloqueos o problemas. | Informes enviados del período con el campo `problemas` no vacío. | Del período |
| **Temas para decidir** | Informes enviados que trajeron temas para decidir en la reunión. | Informes enviados del período con el campo `temas` no vacío (se consolidan en la sección «Temas y acuerdos de la reunión» y en la hoja Excel «Temas para decidir»). | Del período |

---

## 6. Informe general (`app.js`)

Reúne las áreas que la persona marque (Vehículos, Inventario, Equipos, Reuniones y Coordinadores; por defecto las 5) usando las mismas funciones de cada módulo. El índice, el resumen general, los temas para la reunión, el glosario y las hojas del Excel (incluidas «Coordinadores» y «Temas para decidir») se adaptan automáticamente a las áreas y partes seleccionadas.

---

## 7. Cuadre: revisiones automáticas de coherencia (`cuadre.js`)

Herramienta de solo lectura (nunca modifica datos guardados) disponible arriba de los totales en **Consultar** (los 3 módulos) y como línea de acceso rápido en el **Resumen / Panorama** de Jefe y Gerente. Respeta el filtro de bodega o sede permitido para cada persona, trabaja con enteros en pesos y unidades (tolerancia `0`) y agrupa con `Map` en una sola pasada.

### Inventario (`Cuadre.revisarInventario`)
1. **Cantidad distinta a la historia** (`alta`): la cantidad actual del artículo ≠ suma de su historia (inicial + entradas − salidas ± traslados ± ajustes).
2. **Saldo negativo en la historia** (`alta`): en algún momento cronológico el saldo acumulado bajó de 0.
3. **Traslado sin su pareja** (`alta`): salida por traslado sin su entrada correspondiente en la otra bodega, entrada sin salida, o cantidades distintas entre origen y destino.
4. **Compra recibida sin entrada en bodega** (`alta`): compra para bodega (`articuloId` o líneas de bodega) marcada `recibido` sin movimiento de entrada ligado por `compraId`.
5. **Movimiento de artículo inexistente, cantidad inválida o sin fecha** (`alta`/`media`): `articuloId` inexistente, cantidad ≤ 0 en entradas/salidas o 0 en ajustes que no son cambio de precio, o fecha faltante/inválida.
6. **Movimiento sin valor ni costo** (`baja`): movimiento con cantidad distinta de 0 que no tiene `valor`, `costoUnit` ni `costo` en su artículo para sumarlo en pesos.

### Vehículos (`Cuadre.revisarVehiculos`)
1. **Kilometraje fuera de orden** (`alta`): salida con menos km que la llegada anterior, o llegada con menos km que su salida.
2. **Km del carro menor que el último registro** (`alta`): `vehiculo.km` menor que el mayor km registrado en salidas/llegadas, tanqueos, novedades o mantenimientos.
3. **Tanqueo repetido, inválido o sin carro** (`alta`/`media`): dos o más tanqueos iguales (mismo carro, día Colombia, valor y galones), galones o valor ≤ 0, o `vehiculoId` que no existe.
4. **Carro en uso hace más de 3 días** (`media`): estado `en-uso` con salida abierta de hace más de 3 días sin llegada registrada.
5. **Novedad sin carro o con costo negativo** (`alta`/`media`): novedad cuyo `vehiculoId` no existe o con `costo < 0`.

### Equipos (`Cuadre.revisarEquipos`)
1. **Equipo asignado sin acta o acta sin firma** (`alta`/`media`): equipo `asignado` sin acta de entrega, o con acta abierta sin `firmaPersona`.
2. **Equipo entregado a dos personas a la vez** (`alta`): dos o más actas abiertas sin devolución para el mismo equipo.
3. **Devolución sin entrega previa** (`alta`/`media`): devolución en un acta para un equipo que no estaba entregado ahí (o con fecha anterior a la entrega), o paso `devolucion` en historial sin entrega previa.
4. **Estado distinto a su última acta** (`alta`): equipo `bodega`/`recibido` con entrega abierta, o `asignado` cuya última acta ya tiene devolución.
5. **Equipo de baja con entrega abierta** (`alta`): equipo en estado `baja` que todavía figura con entrega abierta en un acta.

---

## Correcciones de la fase D1

Durante la auditoría contra los datos y las pantallas «Resumen» se encontraron y corrigieron estos problemas:

1. **Fechas vacías interpretadas como «hoy» (`informes.js`):** `Informes.fechaCol('')` y `fechaCol(undefined)` devolvían `hoyCol()` en lugar de `''`. Esto podía incluir por error registros sin fecha (por ejemplo, compras aún sin `fechaCompra` o bajas sin `bajaEn`) dentro del período actual. Ahora devuelve `''` y nunca entra en el rango.
2. **Costo total de carros faltante y zona horaria en Vehículos (`vehiculos.js`):** el informe solo mostraba «Combustible» como tarjeta en lugar del **Costo total de los carros** (combustible + novedades + mantenimientos), y `enRango`/`costosDe` cortaba los primeros 10 caracteres en UTC en vez de usar hora de Colombia. Ahora usa hora de Colombia en `enRango` y muestra «Costo total de los carros» con la misma fórmula exacta que Resumen.
3. **Novedades sin carro y fallas críticas mezcladas (`vehiculos.js`):** el conteo de novedades del período incluía novedades sin carro (que Resumen separa), y «Fallas críticas de revisión» sumaba fallas abiertas de períodos anteriores al período actual mientras comparaba contra solo el período anterior. Ahora la cifra del período cuenta únicamente lo ocurrido en el período y las fallas críticas abiertas de antes se reportan aparte en Alertas.
4. **Compras del período en Inventario (`inventario.js`):** el informe usaba `fechaCompra || fechaPedido` y `bodegasCompra` en vez de `fechaCompra` y `bodegasRealesCompra` como la pantalla Resumen. Ahora usa exactamente los mismos filtros y estados (`comprado`, `recibido`, `sin-autorizar` con `valorReal || valorAprox`), cuadrando al peso con Resumen para «Este mes».
5. **Bajas en Equipos comparando foto de hoy con período anterior (`equipos.js`):** la tarjeta de bajas mostraba las bajas pendientes hoy (`bajasPendSede`) pero las comparaba con flecha `▲`/`▼` contra las bajas pedidas del período anterior. Se separó como foto de hoy (`Bajas por aprobar (hoy)`, sin flecha) y con el movimiento del período en su detalle.
6. **Porcentaje `100 %` con cero necesidades y «0 asistentes» sin actas (`reuniones.js`):** cuando un período no tenía necesidades, el porcentaje de cumplimiento mostraba `100 %` por división entre cero; además, sin actas registradas decía «0 asistentes registrados en actas» y `necPer` no excluía viajes reemplazados (`no-va`). Ahora muestra `— (sin necesidades en el período)`, dice «sin actas registradas» cuando no hay actas y excluye viajes `no-va` igual que `progreso()`.
7. **Separación clara «del período» vs «a hoy» y división por cero (`informes.js`):** todas las cifras «a hoy» llevan `(hoy)` y «Foto de hoy (no se compara)» sin flechas `▲`/`▼`; cuando el período anterior fue `0` se evita la división por cero y se explica «(no hubo datos en el período anterior)»; los valores vacíos o no finitos muestran `—` en lugar de `NaN` o `undefined`.
