# Plan: preparar la reunión de mañana (Microsoft 365 + Helisa)

*(Hecho el 2 dic 2026. Solo investigación y un documento. No se toca el código de la app ni se sube nada.)*

## Objetivo
Dejar **un solo documento** en español simple para que Jeiler llegue a la reunión sabiendo: qué hace la app, por qué se hizo, qué herramientas de Microsoft 365 le sirven, cómo se conectaría con Helisa, cómo reemplazar el «bajar y subir Excel», cuánto cuesta (en rangos) y qué responder a las preguntas.

Lo de datos reales, 500 usuarios y la «Fase 6» de escala **queda fuera**: la app sigue en prueba.

## Lo que se encontró en el repo (base para el documento)
- 4 módulos: Equipos, Inventario, Vehículos, Reuniones (`GUIA-DE-LA-APP.md`, cap. 1). Datos y cuentas en Firebase; avisos y agente de correos en Cloudflare Workers; publicada en GitHub Pages.
- Inventario: compras con varias líneas, cotizaciones, autorización en dos pasos por monto, kárdex, 3 bodegas.
- El Excel de hoy: `excel-bd.js` (botón «Descargar base de datos» → se edita → «Subir Excel» → vista previa de lo que agrega/cambia/elimina → «Guardar»). Es seguro pero manual.
- Entrada hoy: correo/clave, Google, invitaciones y códigos (`GUIA-DE-LA-APP.md`, cap. 3).

## Posibles errores de dictado (confirmar con Jeiler)
| Dijo | Probablemente es |
|---|---|
| Microsoft Leads | **Microsoft Lists** (listas con columnas, como una base de datos sencilla) |
| APROLAS | **Power Automate > Aprobaciones (Approvals)** |
| ELISA | **Helisa** (software contable/administrativo colombiano) |
| plan estándar y básico | **Microsoft 365 Business Standard y Business Basic** |

## Pasos

### 1. Confirmar lo básico (antes de investigar)
- Preguntar a Jeiler las 3 dudas de abajo (solo si sigue sin claridad).
- Comprobar: que los 4 nombres de la tabla anterior sean los correctos.

### 2. Investigar qué trae Microsoft 365 Business Basic y Standard
- Archivo de salida: sección 4 del documento final.
- Fuentes: páginas oficiales de Microsoft (planes y precios, límites de SharePoint, Power Automate, Power Apps, Graph, Entra ID). Anotar fecha de consulta y enlace de cada dato.
- Por cada herramienta: **qué es en 1 frase, si está incluida en Basic / Standard / es premium, límite o precio, y para qué le serviría a Control**:
  - SharePoint y OneDrive (fotos, actas, facturas en vez de Firestore): espacio incluido.
  - Microsoft Lists (base de datos sencilla): límites de filas y columnas.
  - Power Automate + Aprobaciones (compras): qué conectores son estándar y cuáles son premium (HTTP, bases externas).
  - Power Apps y Forms: qué sirve sin pagar extra.
  - Teams (avisos, canal de compras, bots de aviso): webhooks y Workflows.
  - Entra ID (login con cuenta de la empresa): si lo trae el plan y qué permiso necesita TI.
  - Microsoft Graph API: cómo la app leería/escribiría en Lists y SharePoint; permisos necesarios.
  - Excel en SharePoint (Excel Online), Office Scripts, Power BI (¿gratis o no?).
  - Outlook/correo compartido para el agente de reuniones (hoy es Gmail + Cloudflare).
- Comprobar: cada fila de la tabla tiene enlace y fecha; lo que no se pudo verificar dice «sin verificar».

### 3. Investigar Helisa
- Archivo de salida: sección 5 del documento final.
- Averiguar: qué versión/producto es (¿Helisa GW, BX u otro?), si tiene **API**, **exportación a Excel/CSV/plano**, **conexión a base de datos (ODBC/SQL)** o módulo de inventario con importación.
- Entender «**virtual por control remoto**» (escritorio remoto o Citrix): qué implica (la app web no puede entrar a una ventana remota; solo se podría por archivos o por un servicio instalado en el servidor).
- Opciones realistas, de más fácil a más difícil: (a) exportar de Helisa a Excel/CSV y que la app lo lea, (b) carpeta compartida en SharePoint con Power Automate, (c) importar a Helisa un archivo que genere la app, (d) conexión directa (solo si el proveedor la ofrece y TI la permite).
- Preguntas que Jeiler debe hacerle al proveedor/TI de Helisa.
- Comprobar: dejar claro qué es **hecho verificado**, qué es **probable** y qué es **hay que preguntar**. No inventar funciones de Helisa.

### 4. Plan para reemplazar «bajar Excel y volver a subirlo»
- Archivo de salida: sección 6 del documento final.
- Comparar 4 caminos con ventajas, desventajas, esfuerzo y costo: (a) Lists/SharePoint como fuente + Graph, (b) Excel en SharePoint leído por Graph, (c) Power Automate que sincroniza, (d) quedarse con Firebase y solo mejorar el Excel (subida desde SharePoint, sin descargar). 
- Recomendar uno con razón de 1–2 frases, y un **plan por etapas pequeño** (sin código).
- Comprobar: cada camino dice qué pasa con permisos, con las fotos y con lo que ya funciona en Firebase.

### 5. Costos mensuales en rangos
- Archivo de salida: sección 7 del documento final.
- Escenarios (todos **sin IVA**, **por mes**, con supuestos escritos y en rango, nunca cifra firme):
  1. Hoy: Firebase + Cloudflare + GitHub (demo).
  2. Con SharePoint para fotos y archivos (sin comprar nada nuevo si ya hay licencias).
  3. Con Lists + Power Automate + Aprobaciones (solo conectores estándar).
  4. Con algo premium (Power Apps/Power Automate premium, Entra ID P1) — solo si hace falta.
- Aclarar: **qué ya paga la empresa** (licencias que ya tiene) y qué sería costo nuevo. Incluir costo de tiempo de TI como pregunta, no como cifra.
- Tabla honesta **Firebase vs Microsoft** para esta app (costo, permisos, velocidad, tiempo real, dependencia, quién lo mantiene, fotos).
- Comprobar: precios con fecha y enlace; moneda indicada (dólar o pesos con la tasa usada).

### 6. Escribir el documento final
- Archivo: `.planes/reunion-microsoft-helisa.md` (nuevo; mismo `.planes/`).
- Estructura:
  1. **La app en 1 página**: qué hace, por qué la hizo Jeiler, en qué le sirve a la empresa (por módulo, con un ejemplo cotidiano de cada uno).
  2. **Guion de 3 minutos** para presentarla.
  3. **Lo que ya tiene la app** (seguridad, roles, permisos, reglas de Firebase) en palabras simples.
  4. Herramientas de Microsoft 365 (paso 2).
  5. Helisa (paso 3).
  6. Cómo dejar atrás el Excel manual (paso 4).
  7. Costos y comparación (paso 5).
  8. **Preguntas probables de ellos y respuestas sugeridas** (mín. 20): seguridad, datos, quién mantiene, respaldos, qué pasa si Jeiler no está, costo, tiempo, Helisa, Microsoft, offline, fotos, errores, usuarios, capacitación, propiedad del código.
  9. **Preguntas de Jeiler para ellos**: dueño de cuentas, TI, permisos Entra ID/SharePoint, plan exacto de Microsoft, acceso a Helisa, dónde corre Helisa, quién aprueba.
  10. **Qué decir si no sabe** y qué NO prometer.
  11. **Qué quedó sin verificar**.
- Reglas: español simple; términos técnicos explicados entre paréntesis; rangos; lo no verificado marcado; sin nombres reales fuera del organigrama autorizado; **sin nombres ni logos de terceros ajenos al proyecto**.
- Comprobar: releer que no haya claves ni datos personales, que cada precio tenga fuente y fecha, y que lo no verificado esté marcado.

### 7. Cierre
- Avisar a Jeiler la ruta del documento y lo que quedó sin verificar. No hacer commit ni subir nada, salvo que Jeiler lo pida.

## Riesgos
- **Precios cambian** y varían por país/moneda: poner fecha y avisar que se confirmen con el distribuidor.
- **Helisa**: la información pública puede ser poca; lo que no se confirme se marca «preguntar al proveedor». Riesgo de prometer algo que Helisa no permite.
- **Permisos de TI**: registrar la app en Entra ID y dar acceso a Graph casi seguro necesita a TI; no prometer plazos.
- **Cuentas Microsoft con cuentas de empresa**: ojo con guardar datos de la empresa en Firebase/Gmail personal; plantearlo como pregunta.
- **Mucho material para un día**: el documento debe tener un resumen de 1 página arriba para leerlo rápido.

## Preguntas para Jeiler
1. ¿Es correcto **Microsoft Lists**, **Aprobaciones de Power Automate** y **Helisa**? (¿Sabes qué Helisa usan: contabilidad, nómina o inventario?)
2. ¿La reunión es con TI, con gerencia o con los dos? (Cambia cuánto detalle técnico va arriba.)
3. ¿Los costos los quieres en **dólares** o en **pesos colombianos** (con qué tasa)?
