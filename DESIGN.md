---
version: 1
name: Demo app de control (mismo diseño de Equipos y Entregas)
description: Tierra y tinta para el equipo de campo en La Guajira. Papel cálido, encabezado de tinta y tablero de cifras que filtra al tocar.

colors:
  marca-encabezado-y-menu: "#0B5A8A" # azul del logo solo en .top y .nav-lateral (oscuro: #12405F); texto #FFFFFF / #EAF3F8
  marca-franja: "#54C0CC, #84A848, #E4B430, #A8603C" # 4 bloques con cortes duros (4px bajo .top, 3px borde derecho de .nav-lateral)
  encabezado-tinta: "#1F2A24"        # --hero: chat (.chat-cab) y avatares de grupo (oscuro: #0A2C3C)
  fondo: "#F5F3EE"                   # papel cálido (oscuro: #0A161D, azul noche)
  superficie: "#FFFFFF"              # tarjetas y barra de pestañas (oscuro: #112330)
  superficie-2: "#EEEBE3"            # notas y superficies hundidas (oscuro: #172D3B)
  campo: "#FCFBF8"                   # entradas de texto y desplegables (oscuro: #0E1F29)
  linea: "#E2DDD2"                   # bordes suaves (oscuro: #22394A)
  linea-2: "#CFC8B9"                 # bordes marcados (oscuro: #2F4B5E)
  tinta: "#1C211E"                   # texto (oscuro: #E8F0F4)
  gris: "#5B615B"                    # texto suave (oscuro: #A3B7C3)
  acento: "#23332C"                  # acción principal y selección (oscuro: #62BCDD celeste, texto #04202A)
  sol: "#D39B32"                     # insignias y marcas de selección (oscuro: #F4B54D; en marca: #E4B430 con texto #241800)
  barra-dato: "#494D4B"              # --barra-dato: barras de cantidad sin estado (oscuro: #A9C3D1)
  estados:
    pendiente: gris (#5E625C / #B0B5AD)
    en-espera: ámbar (#8A5300 / #E8B45C)
    parcial: pizarra (#3B5A78 / #9DB6CF)
    listo: verde (#2B6B47 / #7CC79A)
    peligro: rojo (#A8322A / #F2988E)

typography:
  familia: Nunito variable para el cuerpo, incluida en /fuentes
  display: Bricolage para títulos y cifras del tablero, incluida en /fuentes
  monoespaciada: JetBrains Mono 500 (seriales, fechas, cifras de tabla)
  titulo-vista: 1.55rem / 700 / -0.02em
  titulo-hoja: 1.35rem / 700
  cifra-tablero: 1.95rem / 700, números tabulares
  cuerpo: 16px / 400 / 1.45
  ayuda: 0.84rem, color gris

shapes:
  controles: 8px         # campos, botones y chips
  tarjetas: 12px        # borde fino y sombra leve
  hojas: 16px           # paneles inferiores, centrados en escritorio

icons: Phosphor regular (relleno en la pestaña activa), 1.25em, color heredado. Copiados en iconos.js para usar sin internet.
---

## Overview
Dos apps hermanas que usa un equipo pequeño en campo, casi siempre desde el teléfono y a veces sin señal.
Equipos lleva lo recibido para mantenimiento y backup; Entregas guarda las hojas firmadas y actualiza Equipos.
La interfaz prioriza leer rápido el estado de cada equipo y hacer la siguiente acción con un toque.

## Signature
El encabezado sólido en tinta lleva el logo de la empresa. El tablero muestra cifras en tinta con iconos de estado.
Al tocar una cifra se filtra la lista. Si se toca otra vez, se quita el filtro. Una línea ocre marca la selección.
Una franja roja a la izquierda marca peligro en el tablero. Los colores de las etiquetas y franjas de las listas indican el estado.

## Interacción
- Al cambiar de sección la lista entra escalonada (0,3 s). Al marcar una tarea, el botón brilla en verde.
- Las insignias saltan cuando cambia el número. Los avisos traen icono: verde si salió bien, sol si hay problema.
- Con una hoja abierta, los avisos salen arriba para no tapar Guardar.
- Todo se apaga con "reducir movimiento" del teléfono.

## Do
- Tinta para las acciones principales y ocre para insignias e indicadores de selección. Los colores de estado solo dicen estado.
- Cada propiedad moderna (color-mix, dvh) lleva antes un valor de respaldo para teléfonos viejos.
- Tema automático (el del teléfono) con botón en el encabezado para escoger claro u oscuro; se guarda en el teléfono y lo comparten Equipos y Entregas. Probar los tres.
- Español, voz activa, segunda persona. Los errores dicen qué hacer.
- Cargas con esqueletos que imitan la lista; textos de espera con "…".
- Hojas y diálogos: foco adentro al abrir, Escape cierra solo lo de arriba, el foco vuelve al botón que la abrió.
- Avisar antes de cerrar con cambios sin guardar y antes de todo lo que no se puede deshacer.
- Áreas táctiles de 44px como mínimo (chips y segmentos 38 a 40px).

## Don't
- Evita el azul como acento, los degradados en encabezados y tarjetas, y las cifras del tablero pintadas con colores de estado.
- No guion largo, no tres puntos sueltos, no emojis ni símbolos (✓ ✕ 📷) como iconos.
- No iconos dibujados a mano.
- No `prompt()`, `confirm()` ni `alert()` del navegador: todo dentro de la app.
- No `transition: all`; solo transform, colores y sombras.
- No fuentes ni librerías de diseño desde internet: todo está en el repo para que abra sin señal.

## Demo de la app de control (agregado)
- Mismo sistema que Equipos y Entregas: se copió `comun.css` sin cambios; lo propio está en `demo.css`.
- **Marca:** el emblema del logo de la empresa (círculo de franjas celeste, verde, amarillo y café, sobre blanco) en el encabezado, en la pestaña del navegador y en el acceso directo del teléfono; el logo completo, en una tarjeta blanca, arriba de la entrada. El logo original era de 260 px: se agrandó y se limpió a sus colores planos para que se vea nítido. El logo conserva sus colores originales.
- **Persona:** botón redondo con las iniciales en el encabezado; en la demo todos los avatares van en tinta (ver «Estilo de la demo»). En pantallas de 400 px o menos solo se ven las iniciales.
- **Versión pagada:** franja suave con borde punteado y el ícono `pagada` (chispa). Siempre al final de la vista, nunca tapa una acción.
- **Peligro en el tablero:** `t-peligro` (rojo) solo para lo que es un problema: compra sin autorizar, documento vencido o por vencer.
- **Placa del carro:** amarilla con borde oscuro y letra monoespaciada, como la placa real.
- **Fotos con sello y pantalla de la cámara (`camara.js`):** los botones «Tomar foto» (novedad, recibo del tanqueo, foto del problema, las 5 de la salida o llegada, factura de una compra y lista firmada del acta) abren una pantalla propia de cámara, a pantalla completa y oscura (`.cam`, `z-index: 98`, por encima de las hojas): barra de arriba con «Cancelar», el título y la linterna; en el centro la imagen en vivo; debajo una píldora del GPS («GPS buscando…», «GPS ±15 m» en verde, amarilla si pasa de 50 m, roja sin permiso) y el aviso de estado en voz baja; y abajo los botones «Tomar foto», «Tomar sin GPS» (solo si el GPS tarda), «Otra vez» y «Usar foto». Todos miden 44 px o más. La foto sale con una franja oscura abajo con fecha y hora de Colombia, coordenadas (sin nombre de lugar) y el contexto («ABC 123 · Novedad»): queda dibujada en la imagen. El GPS nunca bloquea la foto. Las 5 fotos de una salida o llegada se toman seguidas con un solo GPS («1 de 5: Frente»). Si la cámara no abre, la pantalla explica por qué y ofrece la cámara del teléfono: esa foto queda marcada «No se tomó en la app». Con «reducir movimiento» el destello de la foto no se anima. Los campos de archivo quedan ocultos (`.archivo-oculto`) y fuera del orden del teclado: solo son el respaldo.
- **Datos de la foto en las tarjetas:** bajo la foto de una novedad, un tanqueo o una salida o llegada va `.foto-nota`: una píldora («GPS ±12 m» en verde; «Sin GPS» o «No se tomó en la app» en amarillo), el enlace subrayado «Ver en el mapa» (abre OpenStreetMap en otra pestaña solo cuando alguien lo toca; 44 px de alto en el teléfono) y, si la foto se guardó más de 10 minutos después de tomada, un aviso en amarillo oscuro («Se guardó 3 horas después de tomada (sin señal o la hora del teléfono estaba mal)»). Las fotos viejas, sin esos datos, no muestran nada nuevo.
- **Fotos de los carros:** botón «Tomar foto» que abre la cámara (el campo de archivo queda oculto, como respaldo); al tomarla sale la miniatura y el botón dice «Cambiar». Salida y llegada: arriba un botón «Tomar las 5 fotos seguidas» y debajo la cuadrícula de 5 (frente, atrás, lados y llantas; cada una se puede repetir sola); en la hoja de vida, fila de miniaturas por cada salida o llegada.
- **Visor de fotos (`.visor`):** tocar la foto de un recibo, una novedad o una salida/llegada la abre a pantalla completa (fondo casi negro, botón de cerrar arriba a la derecha y, en las 5 fotos de una salida, flechas ‹ › con «2 de 5»). Escape y las flechas del teclado son del visor y no mueven lo que hay detrás.
- **Lector de códigos continuo:** sobre la cámara van el contador («Verificados X · Faltan Y»), una píldora con lo último leído (verde = bien, amarillo = aviso, rojo = no sirvió) y el botón «Terminar (X)». Cada lectura suena y vibra.
- **Tarjetas que se tocan** (`.card.clic`, con `role="button"` y `tabindex="0"`): borde y sombra al pasar el mouse, aro de foco visible y se activan con Enter o Espacio (por ejemplo, «Cómo está cada bodega»).
- **Quitar un ítem de una lista de verificados:** botón `×` de 36 px (`.btn-x`) con `aria-label` que dice qué quita.
- **Impresión:** el acta y la orden de compra se imprimen siempre en negro sobre blanco, aunque el teléfono esté en modo oscuro.
- **Placa de equipo con la marca (Equipos):** como en la app de Equipos y Entregas. `.ico.i-<tipo>` (44 px, 13 px de radio) con el icono Phosphor del tipo, un color por familia, y la insignia `.marca` de `marcas.js` (logo en su color sobre píldora blanca, o iniciales). Tamaños: normal, `.eq-grande` (64 px, hoja de vida) y `.eq-mini` (30 px, Personas y acta). La insignia comparte nombre con el logo del encabezado: en `demo.css` se fuerza la píldora con `body.en-app .ico > .marca`. Los grupos de «Agrupar por» son `details.grupo-eq` (flecha que gira, placa o logo, cuenta y resumen a la derecha).
- **Fases por venir:** nota con borde punteado y fondo transparente, para que no se confunda con un aviso.


## Estilo de la demo (caribe.css y combo.css)
Tierra y tinta usa papel cálido, botones principales en tinta y superficies limpias. El ocre destaca insignias, la pestaña activa y la cifra seleccionada. Gris, ámbar, pizarra, verde y rojo identifican estados.

Las tarjetas tienen bordes finos y sombras leves. Los radios son 8 px en controles y filtros, 12 px en tarjetas y 16 px en hojas. Bricolage se usa en títulos y cifras del tablero, Nunito en el cuerpo y JetBrains Mono en seriales, fechas y cifras de tabla. Se mantienen los colores originales del logo sobre blanco, con más margen en el ícono adaptable de Android.

### Marca del logo (solo arriba y a la izquierda)
- Las variables `--marca` (`#0B5A8A` en claro, `#12405F` en oscuro), `--marca-ink` (`#FFFFFF` / `#EAF3F8`), `--marca-suave` y `--marca-sol` (`#E4B430` con texto `#241800`) se aplican **solo** al encabezado superior (`.top`), al menú lateral (`.nav-lateral` / `--nav-*`) y a la barra del teléfono (`theme-color` y `manifest.webmanifest`).
- `--hero` (`#1F2A24` / `#0D100E`) permanece intacto para el chat (`.chat-cab`) y los avatares de grupo, y el resto de la app sigue en Tierra y tinta.
- Debajo del encabezado va una franja de **4 px** (`--franja-logo`) y en el borde derecho del menú lateral una franja vertical de **3 px** (`--franja-logo-v`) con los 4 colores del logo en bloques de cortes duros (sin degradado suave): celeste `#54C0CC`, verde `#84A848`, amarillo `#E4B430` y café `#A8603C`.
- En el menú lateral los grupos llevan título pequeño en mayúsculas (`MÓDULOS`, `MÁS`), el ítem activo lleva fondo `rgba(255,255,255,.14)` con barrita lateral amarilla (`#E4B430`) e insignias amarillas con texto `#241800`.

### Modo oscuro: azul noche (como antes de «Tierra y tinta»)
- Jeiler (2026-12-15) prefirió el oscuro azul de la versión anterior al casi negro: `--bg #0A161D`, `--surface #112330`, `--surface-2 #172D3B`, `--field #0E1F29`, `--line #22394A`, `--line-2 #2F4B5E`, `--fg #E8F0F4`, `--muted #A3B7C3`, `--control-line #7A93A5`, botón principal celeste `--accent #62BCDD` con texto `#04202A`. El modo claro sigue «Tierra y tinta».
- Contraste medido: texto 15,9; texto suave 6,9–7,7; borde de campos 5,0; botón 7,8.
- El encabezado y el menú lateral en `--marca #12405F` con la franja del logo; se distinguen del fondo.

### Reglas de controles y filtros (R1–R6)
- **R1 Navegación:** las secciones de un módulo (`chips secciones`), las pestañas de abajo y el menú lateral se quedan como pestañas (no son elección de filtro).
- **R2 Escoger una opción de una lista** (sede, bodega, estado, período, «Ver por», tipo, rol, persona, artículo, categoría, unidad, semana, orden…): siempre el **desplegable con buscador** (`combo.js`), tenga 2 o 40 opciones, con etiqueta visible arriba. El botón muestra el valor elegido (y sin filtro «Todas las sedes», «Todas las bodegas», «Todos los estados», etc.), con su cuenta `(n)` cuando aplica, y chulo (`check`) a la derecha de la opción elegida en la lista.
- **R3 Escoger varias opciones:**
  - Con **4 o menos opciones cortas** (por ejemplo «Qué incluir» o «Partes» del informe): casillas a la vista (`.multi-casillas`) en una o dos filas con la etiqueta del grupo arriba.
  - Con **5 o más opciones** (por ejemplo «Áreas» del informe general): el mismo desplegable con casillas (`select[multiple]`); el botón dice «Todas» o «X de Y», el panel sigue abierto al marcar y trae «Todas» y «Ninguna» abajo. Cuando exige al menos una opción (`data-min="1"`), solo muestra «Todas» y avisa «Deja al menos una…» si se intenta desmarcar la última.
- **R4 Un solo sí/no** (por ejemplo «Ver también las otras bodegas»): interruptor (`.switch-fila`), no chip.
- **R5 Texto con sugerencias** (`input[list]`, por ejemplo proveedor, conductor o nombre de equipo): el campo se escribe libre y muestra sugerencias filtradas en el mismo panel; si lo escrito no coincide exacto, la primera fila ofrece «Usar "texto"».
- **R6 Cifras del tablero (`.sum`):** no cambian; siguen filtrando al tocar.
- Nunca mezclar en una misma barra de filtros botones y desplegables para el mismo tipo de elección. En listas con varios filtros (`.filtros-barra`), cada control lleva su etiqueta arriba y se envuelve limpiamente en teléfono.

### Componente «desplegable con buscador» (`combo.js` y `combo.css`)
- **Mejora progresiva:** el `<select>` (o `input[list]`) original permanece en el DOM con su mismo `id` y dispara `input`/`change`; un `MutationObserver` lo mejora automáticamente (salvo `data-combo="no"`).
- **Buscador y teclado (ARIA 1.2 combobox):** filtra sin mayúsculas ni tildes («bogota» encuentra «Bogotá») y muestra «Nada coincide con "x"» si no hay resultados. Abre con ↓/↑/Enter/Espacio o escribiendo una letra; ↑/↓/Inicio/Fin navegan, Enter elige, Tab cierra y sigue, y Escape cierra **solo** el panel (sin cerrar la hoja de atrás) devolviendo el foco al botón `-combo`.
- **Foco y errores:** `marcarInvalido`, `aria-invalid="true"` y `.focus()` sobre un `<select>` mejorado se dirigen al botón visible (`id + '-combo'`). El buscador del panel lleva `data-no-cambio` para que `UI.foto()` no dispare «¿Salir sin guardar?» al buscar.
- **Posición y móvil:** el panel usa `position: fixed`, se monta en la hoja activa (`.backdrop`) o `document.body`, abre hacia abajo o hacia arriba según espacio, se recoloca con `visualViewport` y al terminar la animación de la hoja, y nunca enfoca el buscador automáticamente en táctil (`(pointer: coarse)`) para no abrir el teclado sin pedirlo. Filas de 36 px en escritorio y 44 px en teléfono; entrada de 120 ms desactivada con `prefers-reduced-motion`.

### Relieve y estados vacíos

- Las tarjetas que se tocan y las cifras tienen dos sombras, una de contacto y otra difusa. En azul noche también llevan un filo interior de luz arriba. Las franjas de estado y de selección se conservan.
- Con mouse, las tarjetas suben 2 px, ganan sombra y toman un tinte de su estado o del acento en el borde. Al presionar vuelven a su sitio y se encogen al 99 %. Los controles cambian de fondo y sombra. Se conserva el foco visible. Con «reducir movimiento» queda la respuesta visual, sin desplazamiento.
- Las placas de Inicio y de los títulos de módulo usan los colores del logo con un tinte del 14 %. Equipos usa celeste, Inventario verde, Vehículos amarillo y Reuniones café. El icono es oscuro en claro y claro en azul noche. En Inicio aparece una franja fina del mismo color en la parte superior de la tarjeta al pasar el mouse.
- La cifra en cero usa texto gris y conserva el color de estado en su icono y la sombra de su tarjeta. El estado vacío usa una tarjeta con borde punteado, sombra, icono circular con tinte y anillo, título en tinta y texto en `--muted`.
- El saludo muestra la fecha del día y una línea corta con los cuatro colores del logo.

### Barras de datos vs barras de estado
- **Barras de dato** (cantidades por persona, bodega, sede, proveedor, categoría, carro, proyecto o día): usan `--barra-dato` (`#494D4B` en claro, `#A9C3D1` en oscuro; clases `.bf-dato` en resúmenes y `.inf-bar-dato` en informes). Un solo tono neutro para no dar falsas señales de alerta.
- **Barras de estado** (solo cuando cada fila dice un estado como Entregado, En espera, No se entregó, Agotado, Bajo, Disponible, En taller o Vencido): usan sus colores semánticos (`.bf-estado.t-disco|t-org|t-peligro|t-listo` y `.inf-bar-verde|naranja|rojo|azul`).
