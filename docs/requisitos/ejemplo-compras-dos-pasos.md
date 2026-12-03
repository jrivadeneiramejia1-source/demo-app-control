# Ejemplo: requisito ya llenado (Inventario > Compras)

*(Los datos son de ejemplo. Los requisitos reales se confirman con la empresa en la entrevista.)*

## Requisito: Autorización de una compra en dos pasos según el monto
**Tipo:** Funcional — **Módulo:** Inventario (Compras)
**Quién lo pidió:** Coordinación de compras y Gerencia — <fecha por definir en la entrevista>
**Historia:** Como Coordinador de compras, quiero autorizar las compras hasta el monto que fija el Gerente general y que las de más pasen a él, para que nadie gaste de más sin una segunda firma.
**Prioridad:** Debe
**Criterios de aceptación:**
- Dado un pedido de $3.000.000 y el monto del Gerente en $5.000.000, cuando el Coordinador lo autoriza, entonces queda «autorizado» y Compras lo ve en su lista.
- Dado un pedido de $7.000.000, cuando el Coordinador lo aprueba, entonces queda «por-gerente» y solo el Gerente general puede pasarlo a «autorizado» o «rechazado».
- Dado un pedido que hizo el propio Coordinador, cuando intenta autorizarlo, entonces Firebase lo rechaza (nadie autoriza lo suyo).
- Dado cualquier paso, entonces el historial crece en una línea con el correo de quien decidió y la hora del servidor, y no se puede borrar.
**Reglas de negocio:** el monto lo cambia solo el Gerente general (`ajustesApp/compras`). La Jefe NO autoriza.
**Datos personales:** nombre y correo de quien pide y de quien autoriza; foto de las cotizaciones.
**Fuera de alcance:** pagos y causación contable (se hacen en Helisa).
**Cómo se prueba:** `pruebas/reglas.mjs` (ya existen casos de autorización y de «nadie autoriza lo suyo») y una prueba manual con cuentas propias en el Firebase real.
**Pregunta abierta para la entrevista:** ¿el monto es con o sin IVA? ¿varía por proyecto?
**Validado por:** <pendiente>
