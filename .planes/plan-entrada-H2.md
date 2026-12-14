# Fase H2 — Entrada más clara: iniciar sesión primero, personas de ejemplo aparte

Fecha: 14-dic-2026. Pidió: Jeiler (foto de «FleetManager» como referencia). Planeó: Claude. Ejecuta: Gemini.
Rama: `desarrollo`. Va **después** de la Fase H (menú lateral) y sobre lo que ella dejó.

## Por qué
Al presentar la demo, la gente se confunde: la entrada muestra de una vez la lista de 57 «personas de prueba»
y parece que cualquiera puede entrar como cualquiera. Jeiler quiere que la entrada parezca la de una app de verdad
(iniciar sesión / crear cuenta, con el rol debajo) y que las personas de ejemplo queden en un apartado pequeño que
él abre cuando va a mostrar «así lo ve el Gerente, así lo ve el Conductor».

## Lo mejor de cada idea (acordado con Jeiler)
- De su foto: pestañas «Iniciar sesión / Crear cuenta», ícono dentro de cada campo, una línea «Rol» debajo, tarjeta
  limpia y centrada, sin la lista de personas a la vista.
- De su pedido: personas de ejemplo en un apartado pequeño y aparte; ahí se escoge el rol («como Gerente se ve esto»)
  y se entra a hacer todo como esa persona.
- De Claude: en una cuenta **real** el rol no se escoge en un desplegable (cualquiera escogería «Jefe»): lo da el
  código, y la línea «Rol: Gerente» aparece sola al escribirlo (se ve como la foto, sin el riesgo). En el apartado de
  ejemplo, después del rol se escoge la persona (un conductor de Riohacha no ve lo mismo que uno de Bogotá). La lista
  completa queda guardada adentro; se recuerda el último rol usado.

## Cómo debe quedar (vista `#vEntrada`)
Una sola tarjeta centrada (ancho máximo 440 px; en teléfono, el ancho de la pantalla con su margen), con el
diseño de `DESIGN.md` (azul mar, Nunito, controles de 12 px de radio y 44 px de alto):
1. Arriba: el emblema de la empresa (el mismo `iconos/logo-empresa.png`, más pequeño que hoy, ~96 px), el título
   **«Control»** y debajo, en gris: «Equipos, inventario, vehículos y reuniones de la empresa».
2. Dos pestañas segmentadas `#ctPestanas` (`role="tablist"`): **«Iniciar sesión»** (`data-modo="entrar"`) y
   **«Crear cuenta»** (`data-modo="crear"`). Reemplazan a «Es mi primera vez: crear mi cuenta» y a los chips
   «Personas de prueba / Mi cuenta» (`#entradaModo`), que se quitan.
3. **Iniciar sesión:** «Correo» y «Clave» con su ícono adentro del campo a la izquierda (`correo` y `candado` de
   `iconos.js`), botón principal «Entrar», debajo «Olvidé mi clave» (enlace) y una línea «o» con
   «Continuar con Google» (botón secundario). Misma lógica de hoy (`enviarCuenta`, `ctGoogle`, `ctOlvide`).
4. **Crear cuenta:** «Nombre completo» (ícono `persona`), «Correo», «Clave» (con la ayuda de mínimo 10 caracteres)
   y **«Código de tu rol»** (ícono `llave`). Justo debajo del código, una línea **«Rol»** que se llena sola mientras
   escribe: «Rol: Gerente» (en verde) cuando el código es de un rol (`window.DEMO.rolDeCodigo`), «Ese código no es de
   ningún rol: revísalo con tu jefe» (en rojo) cuando ya tiene el largo completo y no sirve, y vacía mientras está
   incompleto. Ayuda del campo: «Te lo da tu jefe. Si te invitaron por correo, déjalo vacío.» El rol de una cuenta
   real **siempre lo decide el código o la invitación**, nunca un desplegable (eso no cambia).
   Botón principal «Crear mi cuenta». Misma lógica de hoy (código pendiente, invitación, correo confirmado).
5. Debajo de la tarjeta, **solo si la demo tiene personas de prueba** (`hayPrueba()`), un botón discreto
   `#btnEjemplo` (ghost, pequeño, ícono `grupo`): **«Probar con personas de ejemplo»**. No se ve la lista.
6. Al tocarlo se abre el panel `#panelEjemplo` (debajo, en la misma vista; `aria-expanded` en el botón) con:
   - Título «Entrar con datos de ejemplo» y una nota corta: «Los nombres y cargos son los del organigrama; todo lo
     demás es inventado. Puedes crear, editar y borrar como esa persona. Para volver a empezar, la Jefe tiene
     "Reiniciar los datos de prueba".»
   - Desplegable **«Rol»** `#ejRol` con los roles de `window.DEMO.ROLES` (texto `rolTxt`), en el orden del archivo,
     más «Gerente general» aparte si hay una persona de ejemplo con ese extra (y lo mismo con otros extras que hoy
     cambian lo que se ve, como «Ve las 3 sedes»), para poder mostrar «así lo ve el Gerente general».
   - Desplegable **«Persona»** `#ejPersona` con las personas de ejemplo de ese rol («Nombre · Sede»); la primera
     escogida. Debajo, la línea de «qué ve» de esa persona (`window.DEMO.queVe`) y su cargo.
   - Botón principal **«Entrar como Gerente»** (el texto cambia con el rol) → entra con esa persona usando la misma
     función de hoy (`entrarComo(correo, boton)`).
   - Un `<details>` pequeño **«Ver todas las personas (57)»** con la lista agrupada que existe hoy (buscador,
     «Agrupar por», tarjetas `.persona-card` dentro de `#entradaLista`), para quien la prefiera.
   - El último rol y persona escogidos se recuerdan en `localStorage` (`cp_ejemplo`) y el panel abre con ellos.
7. Se quitan de la entrada el texto `#notaDemo` de arriba y el párrafo que hoy presenta la lista. Si la demo NO tiene
   personas de prueba (interruptor apagado), solo queda la tarjeta de iniciar sesión, como hoy con «Mi cuenta».
8. Errores dentro de la tarjeta (`#ctErr`) como hoy; `#entradaErr` sigue sirviendo para fallas al entrar como ejemplo
   y debe quedar dentro de `#panelEjemplo`.
9. Accesibilidad: etiquetas visibles en todos los campos (el ícono es decorativo, `aria-hidden`), pestañas con
   flechas izquierda/derecha, foco visible, 44 px, contraste AA en claro y oscuro, «reducir movimiento» sin animación
   al abrir el panel. A 360 px en tema oscuro no desborda.

## Contexto
- Lógica actual de la entrada en `app.js`: `pintarEntrada`, `pintarModoEntrada` (variables `modoEntrada` y
  `modoCuenta`), `enviarCuenta`, `tarjetaPersona`, `porUnidad`, `filtrarPersonas`, `entrarComo` y los manejadores en
  `conectarEventos` (`entradaModo`, `ctCambiar`, `ctOlvide`, `ctGoogle`). HTML en `index.html` (`#vEntrada`).
- Datos de personas y roles: `personas.js` (`window.DEMO.ROLES`, `PERSONAS`, `queVe`, `sedeDe`, `rolDeCodigo`,
  `EXTRAS`). **No se cambia `personas.js`.**
- La hoja «Cambiar de persona» (`#shPersona`, dentro de la app) se queda como está.

## Pasos
1. `index.html`: rehacer `#vEntrada` como arriba (conservar los id que la lógica usa: `ctForm`, `ctCorreo`, `ctClave`,
   `ctNombre`, `ctCodigo`, `ctBoton`, `ctErr`, `ctGoogle`, `ctOlvide`, `entradaLista`, `entradaErr`).
2. `app.js`: `modoEntrada` desaparece (ya no hay «prueba/cuenta»); `modoCuenta` lo cambian las pestañas. Agregar el
   panel de ejemplo (`#btnEjemplo`, `#ejRol`, `#ejPersona`, `cp_ejemplo`) y la línea de «Rol» en vivo bajo el código.
3. `demo.css`: estilos de la tarjeta, las pestañas, los campos con ícono y el panel. Subir `?v=`.
4. Pruebas (`pruebas/prueba.mjs`, `pruebas/mejoras.mjs`, `pruebas/navegacion.mjs`):
   - El ayudante `entrar(page, rol)` y los demás que tocan `#entradaLista` deben abrir primero `#btnEjemplo` y
     «Ver todas las personas» si están cerrados (una función `abrirEjemplos(page)`), sin cambiar lo que comprueban.
   - Donde hoy se toca `#entradaModo [data-modo="cuenta"]` / `[data-modo="prueba"]` o `#ctCambiar`, usar
     `#ctPestanas [data-modo="entrar"|"crear"]` (la cuenta ya es lo primero que se ve).
   - Pruebas nuevas (capturas desde el número que siga): la entrada muestra la tarjeta y NO muestra personas;
     tocar `#btnEjemplo` abre el panel; escoger «Conductor» en `#ejRol` llena `#ejPersona` solo con conductores y
     el botón dice «Entrar como Conductor»; entrar deja la app como ese conductor; al volver a salir el panel recuerda
     el rol; en «Crear cuenta», escribir un código válido de Gerente muestra «Rol: Gerente» y uno inválido completo
     muestra el aviso; 360 px oscuro sin desborde; axe sin fallas serias en la entrada.
   Anotar con `CAMBIO:` cada prueba vieja que se adapte.

## Verificar
1. `npm run lint` → 0 errores.
2. `npm run pruebas` → todo pasa.
3. Capturas de la entrada (cerrada, panel abierto, crear cuenta con rol) en 1366, 412 y 360 oscuro.

## No hacer
- No tocar `personas.js`, `firestore.rules`, `comun.css`, `sw.js`, `agente/`, `avisos/`, `buzon/`.
- No dejar escoger el rol a una cuenta real (solo código o invitación).
- No quitar la lista completa de personas: solo queda guardada dentro del panel.
- No hacer commit, no cambiar de rama, no subir nada.

## Acordado en el debate con Gemini (vuelta 1)
- P1 ACEPTO: al salir de la sesión, la entrada vuelve siempre a la pestaña «Iniciar sesión» y se limpian la línea
  «Rol» y los errores.
- P2 ACEPTO: `#ctPestanas` usa una clase propia (no `.seg`) y ARIA completo de pestañas: `role="tab"`,
  `aria-selected`, `aria-controls` y un `role="tabpanel"` enlazado con `aria-labelledby`.
- H1 ACEPTO: adaptar también `pruebas/camara.mjs` (entra con `#entradaLista [data-rol="jefe"]`) y en
  `pruebas/prueba.mjs` la revisión de `#notaDemo` (cambiarla por: la entrada no muestra personas hasta tocar
  `#btnEjemplo`) y los otros puntos que esperan `#entradaLista` visible (~2783, ~2796, ~2889): todos pasan por
  `abrirEjemplos(page)`.
- H2 ACEPTO: no se rompe el registro por invitación. `ctCodigoD` desaparece del HTML, de `app.js` y de las pruebas;
  `conCodigo` pasa a ser `crear && !!$('ctCodigo').value.trim()`. «Nombre completo» es obligatorio solo si se escribe
  un código; sin código (invitado) es opcional y su ayuda lo dice: «Si te invitaron, puedes dejarlo vacío: tu nombre
  viene en la invitación».
- H3 ACEPTO: la línea «Rol» cuenta letras y números sin guiones: con menos de 11 queda vacía; con 11 o más usa
  `nube.limpiarCodigo(valor)` y luego `window.DEMO.rolDeCodigo`. Acepta minúsculas y espacios.
- H4 ACEPTO: en `#ejRol` solo van aparte los extras donde hay personas de ejemplo **con y sin** ese extra en el
  mismo rol (Gerente general, Encargada de reuniones, Transporte · Ve las 3 sedes). Ángel Ortiz sigue en «Soporte».
- Q1: «Continuar con Google» se ve en las **dos** pestañas (con Google también se crea la cuenta y después se pide el
  código), con el texto «Continuar con Google».

## Revisión de Claude (después de Gemini)
- Los 5 CAMBIO de Gemini revisados y aceptados (botón «Entrar como…» bloqueado mientras entra, `?v=`, pruebas adaptadas
  con `abrirEjemplos`, animación del panel sin `opacity: 0` para el contraste).
- Arreglado en `nav.js`: con el buscador abierto, si llegan datos nuevos se vuelve a buscar (antes se quedaba en
  «Sin resultados» si se buscaba justo al entrar o con mala señal).
- Resultado: lint 0; `prueba.mjs` 1227/0; `navegacion.mjs` 28/0; `mejoras.mjs` con las mismas fallas de cámara y
  antivirus que el código de antes. `reglas` sin correr (sin Java en este PC; no cambiaron).
