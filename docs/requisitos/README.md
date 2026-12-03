# Requisitos de Control

Aquí se escribe **qué debe hacer la app y cómo se comprueba**, antes de programarlo. Sirve para no construir lo que nadie pidió, para que la empresa vea qué se entrega y para que cada cosa tenga una prueba.

> **El repo es público:** solo datos inventados. Nada de nombres de personas de las entrevistas, cifras reales de la empresa ni nombres de comunidades. Lo sensible va en la copia privada (ver `CLAUDE.md`).

## Qué hay en esta carpeta
- `plantilla-requisito.md`: la plantilla de un requisito (también es el cuerpo del issue).
- `ejemplo-compras-dos-pasos.md`: un requisito ya llenado (Inventario > Compras).
- `preguntas-entrevista.md`: preguntas para entrevistar a cada tipo de persona de la empresa.
- `requisitos-no-funcionales.md`: lo que falta por definir (rapidez, sin señal, respaldo, auditoría…).

## Las piezas (en palabras simples)
- **Requisito funcional:** lo que la app hace. Ejemplo: «Bodega registra una salida».
- **Requisito no funcional (RNF):** cómo lo hace. Ejemplos: rápido, seguro, sin señal, accesible.
- **Restricción:** algo que no se puede cambiar. Ejemplos: «3 bodegas fijas», «Microsoft 365 ya pagado».
- **Historia:** «Como [rol], quiero [algo], para [beneficio]».
- **Criterios de aceptación:** cómo se comprueba que quedó bien: «Dado… cuando… entonces…».
- **Prioridad (MoSCoW):** Debe (*Must*), Debería (*Should*), Podría (*Could*), Esta vez no (*Won't*).
- **Trazabilidad:** poder seguir el hilo pregunta de entrevista → issue → PR → prueba.

## Cómo se lleva con los issues del repo
1. **Un issue por requisito**, con `plantilla-requisito.md` como cuerpo (al crear un issue en GitHub aparece la plantilla «Requisito»).
2. **Etiquetas** (ver `docs/agents/triage-labels.md`):
   - todo requisito nuevo entra con `needs-triage` (lo revisa Jeiler);
   - si falta una respuesta de la empresa: `needs-info`, con la pregunta escrita en un comentario;
   - con criterios claros y validado: `ready-for-agent` (lo puede programar un agente) o `ready-for-human` (necesita una decisión, una consola o una prueba en un celular real);
   - si la empresa dice «esta vez no»: `wontfix`, con el motivo en un comentario.
3. **Un issue padre por módulo** («Requisitos de Inventario») con sub-issues, como explica `docs/agents/issue-tracker.md`.
4. **Trazabilidad:** el PR dice `Cierra #n`, y la prueba lleva el número en su nombre (por ejemplo `'#42 coordinador no autoriza lo suyo'`).
5. Usar las palabras de la app (Jefe, Bodega, compra, pedido de material).

Crear los issues de verdad es publicar: se hace solo cuando Jeiler diga «sí».
