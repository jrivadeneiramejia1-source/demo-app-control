---
version: 1
name: Demo app de control (mismo diseño de Equipos y Entregas)
description: Tierra y tinta para el equipo de campo en La Guajira. Papel cálido, encabezado de tinta y tablero de cifras que filtra al tocar.

colors:
  encabezado: "#1F2A24"      # sólido (oscuro: #0D100E)
  fondo: "#F5F3EE"           # papel cálido (oscuro: #111412)
  superficie: "#FFFFFF"      # tarjetas (oscuro: #181C19)
  superficie-2: "#EEEBE3"    # notas y superficies hundidas
  linea: "#E2DDD2"
  tinta: "#1C211E"          # texto (oscuro: #ECEDE8)
  gris: "#5B615B"           # texto suave (oscuro: #A6ABA3)
  acento: "#23332C"         # acción principal y filtro activo (oscuro: #E9E4D6)
  sol: "#D39B32"            # insignias y marcas de selección (oscuro: #E2AE4C)
  estados:
    pendiente: gris (#5E625C / #A1A59E)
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
- **Fases por venir:** nota con borde punteado y fondo transparente, para que no se confunda con un aviso.


## Estilo de la demo (caribe.css)
Tierra y tinta usa papel cálido, un encabezado de tinta sólida y botones principales en tinta. El ocre destaca las insignias, la pestaña activa y la cifra seleccionada. Gris, ámbar, pizarra, verde y rojo identifican estados.

Las tarjetas tienen bordes finos y sombras leves. Los radios son 8 px en controles y filtros, 12 px en tarjetas y 16 px en hojas. Bricolage se usa en títulos y cifras del tablero, Nunito en el cuerpo y JetBrains Mono en seriales, fechas y cifras de tabla. Se mantienen los colores originales del logo sobre blanco, con más margen en el ícono adaptable de Android.
