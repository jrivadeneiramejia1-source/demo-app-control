/* datos-demo.js — Datos de ejemplo de la demo (100 % inventados).
   Define window.DatosDemo.generar(hoy) y devuelve los documentos de cada colección
   con IDs fijos. Todas las fechas son relativas a `hoy`, para que la demo siempre se vea actual.
   Esquema: sección "Colecciones" de la especificación de la fase 2. */
(function () {
  'use strict';

  function generar(hoy) {
    const esFecha = Object.prototype.toString.call(hoy) === '[object Date]' && !isNaN(hoy);
    const base = esFecha ? hoy : new Date();
    const dos = n => String(n).padStart(2, '0');

    // Fecha local 'YYYY-MM-DD' desplazada n días respecto a hoy (maneja cambio de mes y de año).
    function dias(n) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
      return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
    }
    // Marca de tiempo ISO desplazada n días, a la hora local indicada.
    function iso(n, h, min) {
      // Nunca en el futuro: si se reinicia temprano (antes de la hora del aviso), queda un minuto antes de ahora.
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n, h, min || 0, 0);
      return new Date(Math.min(d.getTime(), base.getTime() - 60000)).toISOString();
    }

    // ---------- EQUIPOS ----------
    // Los que están en Recibidos esperan mantenimiento y backup (pendientes) antes de volver a bodega.
    // Cédulas inventadas de las personas que tienen equipos (el acta las pide).
    const CED = { 'Jorge Ibarra': '1020304050', 'Liliana Torres': '1030405060', 'Camilo Suárez': '1040506070', 'Andrés Mendoza': '1050607080', 'Paola Ríos': '1070809010', 'Oscar Farfán': '1080901020',
      // Personas del organigrama y de campo que reciben equipos en la historia ampliada (cédulas inventadas).
      'Margaret Pulido': '1090111222', 'Milena Bermúdez': '1090222333', 'Viviana Ardila': '1090333444', 'Elkin Bruno': '1090444555', 'Luis Humberto López': '1090555666', 'Julio Flórez': '1090666777' };
    function equipo(serial, tipo, marca, modelo, estado, asignadoA, proyecto, ultimoMtto, ultimoBackup, obs, historial, sede) {
      return { serial, tipo, marca, modelo, estado, asignadoA: estado === 'bodega' ? '' : asignadoA, asignadoCedula: estado === 'bodega' ? '' : CED[asignadoA] || '', proyecto, ultimoMtto, ultimoBackup, obs,
        sede: sede || 'Bogotá',
        pendientes: estado === 'recibido' ? { mtto: true, backup: true } : { mtto: false, backup: false }, historial };
    }
    const H = (n, tipo, persona, nota, hojaId) => Object.assign({ fecha: dias(n), tipo, persona, nota }, hojaId ? { hojaId } : {});

    const equipos = {
      'eq-001': equipo('DEMO-0001', 'Portátil', 'Lenovo', 'ThinkPad E14', 'asignado', 'Jorge Ibarra', 'Proyecto Costa Norte',
        dias(-3), dias(-2), '', [
          H(-120, 'mantenimiento', 'Fabián Barbosa', 'Limpieza general y cambio de pasta térmica'),
          H(-60, 'entrega', 'Jorge Ibarra', 'Entregado para el trabajo de campo', 'ac1'),
          H(-40, 'mantenimiento', 'Fabián Barbosa', 'Revisión de rutina y actualización del sistema'),
          H(-12, 'backup', 'Fabián Barbosa', 'Copia de las carpetas de reuniones'),
          H(-3, 'mantenimiento', 'Fabián Barbosa', 'Limpieza preventiva y revisión de teclado'),
          H(-2, 'backup', 'Fabián Barbosa', 'Copia semanal de actas e informes')
        ]),
      'eq-002': equipo('DEMO-0002', 'Portátil', 'HP', 'ProBook 440', 'asignado', 'Paola Ríos', 'Proyecto Costa Norte',
        dias(-210), dias(-30), 'Batería dura poco, revisar en el próximo mantenimiento', [
          H(-210, 'mantenimiento', 'Fabián Barbosa', 'Limpieza de ventilador y revisión de disco'),
          H(-150, 'entrega', 'Paola Ríos', 'Entregado a Paola para el registro de asistentes'),
          H(-30, 'backup', 'Fabián Barbosa', 'Copia de fotos y listas de asistencia')
        ]),
      'eq-003': equipo('DEMO-0003', 'Portátil', 'Dell', 'Latitude 5420', 'asignado', 'Andrés Mendoza', 'Proyecto Ruta Alta',
        dias(-10), dias(-20), '', [
          H(-95, 'mantenimiento', 'Fabián Barbosa', 'Mantenimiento preventivo'),
          H(-90, 'entrega', 'Andrés Mendoza', 'Entregado para el Proyecto Ruta Alta'),
          H(-20, 'backup', 'Fabián Barbosa', 'Copia de documentos del proyecto'),
          H(-10, 'mantenimiento', 'Fabián Barbosa', 'Actualización de antivirus y limpieza preventiva')
        ]),
      'eq-004': equipo('DEMO-0004', 'Tableta', 'Samsung', 'Galaxy Tab A8', 'asignado', 'Liliana Torres', 'Proyecto Ruta Alta',
        dias(-70), '', 'Se usa para tomar fotos y firmas en las reuniones', [
          H(-70, 'mantenimiento', 'Fabián Barbosa', 'Actualización y limpieza de archivos'),
          H(-35, 'entrega', 'Liliana Torres', 'Entregada para las reuniones de la ruta alta', 'ac2')
        ]),
      'eq-005': equipo('DEMO-0005', 'GPS', 'Garmin', 'GPSMAP 65', 'asignado', 'Camilo Suárez', 'Proyecto Costa Norte',
        dias(-100), '', '', [
          H(-100, 'mantenimiento', 'Fabián Barbosa', 'Carga de mapas y revisión de batería'),
          H(-25, 'entrega', 'Camilo Suárez', 'Entregado para la salida a la costa', 'ac3')
        ]),
      'eq-006': equipo('DEMO-0006', 'Celular', 'Motorola', 'Moto G54', 'asignado', 'Oscar Farfán', 'Proyecto Costa Norte',
        dias(-55), '', '', [
          H(-55, 'mantenimiento', 'Fabián Barbosa', 'Limpieza de memoria y actualización'),
          H(-50, 'entrega', 'Oscar Farfán', 'Entregado al conductor para el contacto en ruta')
        ]),
      'eq-007': equipo('DEMO-0007', 'Portátil', 'Lenovo', 'ThinkPad E14', 'bodega', 'Bodega', '',
        dias(-230), dias(-45), 'Listo para entregar', [
          H(-230, 'mantenimiento', 'Fabián Barbosa', 'Mantenimiento completo'),
          H(-150, 'entrega', 'Jorge Ibarra', 'Entregado para el trabajo de campo'),
          H(-45, 'devolucion', 'Jorge Ibarra', 'Devuelto al terminar el proyecto'),
          H(-45, 'backup', 'Fabián Barbosa', 'Copia de la información antes de guardarlo')
        ]),
      'eq-008': equipo('DEMO-0008', 'Impresora', 'Epson', 'EcoTank L3250', 'bodega', 'Bodega', '',
        dias(-60), '', 'Tiene tinta completa', [
          H(-60, 'mantenimiento', 'Fabián Barbosa', 'Limpieza de cabezal y revisión de tanques')
        ]),
      'eq-009': equipo('DEMO-0009', 'Disco duro externo', 'Seagate', 'Expansion 2 TB', 'bodega', 'Bodega', '',
        dias(-20), dias(-20), 'Disco con copias de reuniones anteriores', [
          H(-80, 'entrega', 'Paola Ríos', 'Entregado para guardar videos de reuniones'),
          H(-22, 'devolucion', 'Paola Ríos', 'Devuelto con las copias terminadas'),
          H(-20, 'mantenimiento', 'Fabián Barbosa', 'Revisión del disco sin errores')
        ], 'Bogotá'),
      'eq-010': equipo('DEMO-0010', 'Portátil', 'HP', 'ProBook 440', 'recibido', 'Liliana Torres', 'Proyecto Ruta Alta',
        dias(-190), dias(-75), 'Teclado con una tecla floja', [
          H(-190, 'mantenimiento', 'Fabián Barbosa', 'Mantenimiento preventivo'),
          H(-130, 'entrega', 'Liliana Torres', 'Entregado para el Proyecto Ruta Alta', 'ac4'),
          H(-75, 'backup', 'Fabián Barbosa', 'Copia de documentos'),
          H(-9, 'devolucion', 'Liliana Torres', 'Traído para mantenimiento por la tecla floja', 'ac4')
        ]),
      'eq-011': equipo('DEMO-0011', 'Tableta', 'Lenovo', 'Tab M10', 'recibido', 'Jorge Ibarra', 'Proyecto Costa Norte',
        dias(-80), '', 'No carga bien, probar el cable y el puerto', [
          H(-80, 'mantenimiento', 'Fabián Barbosa', 'Actualización del sistema'),
          H(-45, 'entrega', 'Jorge Ibarra', 'Entregada para el trabajo de campo', 'ac5'),
          H(-1, 'devolucion', 'Jorge Ibarra', 'Traída porque no carga bien', 'ac5')
        ]),
      'eq-012': equipo('DEMO-0012', 'Portátil', 'Dell', 'Latitude 5420', 'recibido', 'Andrés Mendoza', 'Proyecto Ruta Alta',
        dias(-215), dias(-100), 'Pantalla con una raya y el equipo se calienta', [
          H(-215, 'mantenimiento', 'Fabián Barbosa', 'Limpieza interna'),
          H(-170, 'entrega', 'Andrés Mendoza', 'Entregado para el Proyecto Ruta Alta', 'ac6'),
          H(-100, 'backup', 'Fabián Barbosa', 'Copia de archivos del proyecto'),
          H(0, 'devolucion', 'Andrés Mendoza', 'Traído para revisar el calentamiento', 'ac6')
        ])
    };

    // Ciclo de vida de ejemplo (todo inventado): verificaciones, compras y garantías, una baja pedida (que la Jefe puede aprobar) y un equipo ya dado de baja.
    const SOPORTE = 'Ángel Ortiz', PROV = ['Tecnoventas Ejemplo S. A. S.', 'Equipos del Caribe Ejemplo'];
    ['eq-001', 'eq-002', 'eq-003', 'eq-004', 'eq-005', 'eq-006', 'eq-009'].forEach(id => Object.assign(equipos[id], { verificadoEn: dias(-30), verificadoPor: SOPORTE }));
    Object.assign(equipos['eq-007'], { verificadoEn: dias(-250), verificadoPor: SOPORTE });
    Object.assign(equipos['eq-001'], { fechaCompra: dias(-700), garantiaHasta: dias(18), proveedor: PROV[0], costo: 3200000 });
    Object.assign(equipos['eq-002'], { fechaCompra: dias(-900), garantiaHasta: dias(-100), proveedor: PROV[0], costo: 2800000 });
    Object.assign(equipos['eq-003'], { fechaCompra: dias(-400), garantiaHasta: dias(330), proveedor: PROV[1], costo: 3500000 });
    Object.assign(equipos['eq-004'], { fechaCompra: dias(-340), garantiaHasta: dias(25), proveedor: PROV[1], costo: 1400000 });
    Object.assign(equipos['eq-007'], { fechaCompra: dias(-800), garantiaHasta: dias(-60), proveedor: PROV[0], costo: 3200000 });
    const TXT_BAJA12 = 'La pantalla tiene una raya y el equipo se apaga por el calor; el arreglo sale más caro que uno nuevo.';
    equipos['eq-012'].bajaPedida = { motivo: 'danado', nota: TXT_BAJA12, por: 'Fabián Barbosa', porRol: 'equipos', en: dias(-1) };
    equipos['eq-012'].historial.push(H(-1, 'baja-pedida', 'Fabián Barbosa', 'Dañado sin arreglo: ' + TXT_BAJA12));
    const TXT_BAJA13 = 'Ya no enciende y no hay repuestos para este modelo.';
    equipos['eq-013'] = Object.assign(equipo('DEMO-0013', 'Portátil', 'Acer', 'Aspire 5', 'baja', '', '', dias(-300), dias(-300), 'Retirado: ya no enciende', [
      H(-420, 'mantenimiento', 'Fabián Barbosa', 'Mantenimiento preventivo'),
      H(-300, 'mantenimiento', 'Fabián Barbosa', 'Se cambió el disco y no mejoró'),
      H(-20, 'baja-pedida', 'Fabián Barbosa', 'Obsoleto: ' + TXT_BAJA13),
      H(-18, 'baja', 'Carolina Castillo', 'Obsoleto: ' + TXT_BAJA13)
    ]), { bajaPedida: { motivo: 'obsoleto', nota: TXT_BAJA13, por: 'Fabián Barbosa', porRol: 'equipos', en: dias(-20) }, bajaPor: 'Carolina Castillo', bajaEn: dias(-18),
      fechaCompra: dias(-1500), garantiaHasta: dias(-1100), proveedor: PROV[0], costo: 2100000 });

    // ---- Historia ampliada (versión 25, repartida entre sedes en versión 27): 10 equipos más, con su recorrido completo.
    // Quién hace qué: Fabián (Bogotá), Kevin (Riohacha) y Mónica (Guamal) entregan, reciben y reparan en su sede; Ángel (Soporte) verifica y revisa actas en las 3 sedes; Carolina (Jefe) aprueba bajas.
    const ENC_R = 'Kevin Solano', ENC_G = 'Mónica Rangel';
    const encDeSede = s => (s === 'Riohacha' ? ENC_R : s === 'Guamal' ? ENC_G : 'Fabián Barbosa');
    Object.assign(equipos, {
      'eq-014': equipo('DEMO-0014', 'Portátil', 'Dell', 'Latitude 5420', 'asignado', 'Margaret Pulido', 'Proyecto Costa Norte', dias(-4), dias(-2), 'Teclado nuevo desde la reparación', [
        H(-205, 'mantenimiento', ENC_R, 'Mantenimiento preventivo y actualización'),
        H(-160, 'entrega', 'Margaret Pulido', 'Entregado a la Coordinadora SGI para sus visitas', 'ac10'),
        H(-95, 'mantenimiento', ENC_R, 'Reparación: se cambió el teclado por un derrame de café'),
        H(-40, 'backup', ENC_R, 'Copia de informes y fotos de las visitas'),
        H(-4, 'mantenimiento', ENC_R, 'Actualización del sistema y limpieza de ventilador'),
        H(-2, 'backup', ENC_R, 'Copia semanal de fotos y registros de campo')], 'Riohacha'),
      'eq-015': equipo('DEMO-0015', 'Portátil', 'HP', 'ProBook 440', 'asignado', 'Milena Bermúdez', 'Proyecto Ruta Alta', dias(-60), dias(-25), '', [
        H(-190, 'mantenimiento', ENC_R, 'Mantenimiento preventivo'),
        H(-120, 'entrega', 'Milena Bermúdez', 'Entregado para las visitas de la ruta alta', 'ac11'),
        H(-60, 'mantenimiento', ENC_R, 'Reparación: se cambió la batería que no cargaba'),
        H(-25, 'backup', ENC_R, 'Copia de fotos y actas de visita')], 'Riohacha'),
      'eq-016': equipo('DEMO-0016', 'Tableta', 'Samsung', 'Galaxy Tab A8', 'asignado', 'Viviana Ardila', 'Proyecto Ruta Alta', dias(-15), '', 'Se usa para firmas y fotos en campo', [
        H(-130, 'mantenimiento', ENC_R, 'Actualización y limpieza de archivos'),
        H(-75, 'entrega', 'Viviana Ardila', 'Entregada para los contratos de la ruta alta', 'ac12'),
        H(-15, 'mantenimiento', ENC_R, 'Reparación: se cambió el vidrio de la pantalla')], 'Riohacha'),
      'eq-017': equipo('DEMO-0017', 'Celular', 'Motorola', 'Moto G54', 'asignado', 'Elkin Bruno', 'Proyecto Costa Norte', dias(-60), dias(-11), '', [
        H(-60, 'mantenimiento', ENC_R, 'Limpieza de memoria y actualización'),
        H(-55, 'entrega', 'Elkin Bruno', 'Entregado a logística para hablar con los conductores', 'ac13'),
        H(-11, 'backup', ENC_R, 'Copia de contactos y registros de ruta')], 'Riohacha'),
      'eq-018': equipo('DEMO-0018', 'Proyector', 'Epson', 'EB-X06', 'bodega', 'Bodega', '', dias(-60), '', 'Lámpara nueva. Listo para entregar', [
        H(-180, 'mantenimiento', ENC_R, 'Limpieza del lente y revisión del cable'),
        H(-110, 'entrega', 'Luis Humberto López', 'Entregado para las charlas con la comunidad', 'ac14'),
        H(-62, 'devolucion', 'Luis Humberto López', 'Devuelto: la imagen salía oscura', 'ac14'),
        H(-60, 'mantenimiento', ENC_R, 'Reparación: se cambió la lámpara y se limpió el lente')], 'Riohacha'),
      'eq-019': equipo('DEMO-0019', 'Impresora', 'HP', 'LaserJet Pro M404', 'bodega', 'Bodega', '', dias(-9), '', 'Tiene tóner nuevo', [
        H(-90, 'mantenimiento', ENC_G, 'Cambio de tóner y limpieza de rodillos'),
        H(-9, 'mantenimiento', ENC_G, 'Limpieza de rodillos y prueba de impresión')], 'Guamal'),
      'eq-020': equipo('DEMO-0020', 'Disco duro externo', 'WD', 'Elements 1 TB', 'bodega', 'Bodega', '', dias(-99), dias(-99), 'Disco con los videos de las reuniones de ruta alta', [
        H(-140, 'entrega', 'Viviana Ardila', 'Entregado para guardar los videos de las reuniones', 'ac15'),
        H(-100, 'devolucion', 'Viviana Ardila', 'Devuelto con los videos copiados', 'ac15'),
        H(-99, 'backup', ENC_G, 'Copia de los videos de las reuniones')], 'Guamal'),
      'eq-021': equipo('DEMO-0021', 'Portátil', 'Acer', 'Aspire 3', 'baja', '', '', dias(-250), dias(-250), 'Retirado: la placa no enciende', [
        H(-400, 'mantenimiento', ENC_G, 'Mantenimiento preventivo'),
        H(-250, 'mantenimiento', ENC_G, 'Reparación: se cambió el disco y la batería'),
        H(-26, 'baja-pedida', ENC_G, 'Dañado sin arreglo: Se mojó con agua y la placa no enciende; el arreglo cuesta más que uno nuevo.'),
        H(-24, 'baja', 'Carolina Castillo', 'Dañado sin arreglo: Se mojó con agua y la placa no enciende; el arreglo cuesta más que uno nuevo.')], 'Guamal'),
      'eq-022': equipo('DEMO-0022', 'Cámara', 'Canon', 'PowerShot SX430', 'asignado', 'Julio Flórez', 'Proyecto Costa Norte', dias(-5), '', 'Con su estuche y tarjeta de memoria', [
        H(-70, 'mantenimiento', ENC_G, 'Limpieza del lente y revisión de la batería'),
        H(-45, 'entrega', 'Julio Flórez', 'Entregada para tomar las fotos de las reuniones', 'ac16'),
        H(-5, 'mantenimiento', ENC_G, 'Revisión de lente, batería y limpieza general')], 'Guamal'),
      'eq-023': equipo('DEMO-0023', 'Portátil', 'Lenovo', 'IdeaPad 3', 'bodega', 'Bodega', '', dias(-68), dias(-66), 'Pantalla nueva. Listo para entregar', [
        H(-200, 'entrega', 'Camilo Suárez', 'Entregado para el trabajo de campo', 'ac17'),
        H(-70, 'devolucion', 'Camilo Suárez', 'Devuelto con la pantalla rota', 'ac17'),
        H(-68, 'mantenimiento', ENC_G, 'Reparación: se cambió la pantalla'),
        H(-66, 'backup', ENC_G, 'Copia de la información antes de guardarlo')], 'Guamal')
    });
    Object.assign(equipos['eq-021'], { bajaPedida: { motivo: 'danado', nota: 'Se mojó con agua y la placa no enciende; el arreglo cuesta más que uno nuevo.', por: ENC_G, porRol: 'equipos', en: dias(-26) },
      bajaPor: 'Carolina Castillo', bajaEn: dias(-24), fechaCompra: dias(-1300), garantiaHasta: dias(-930), proveedor: PROV[1], costo: 1900000 });
    ['eq-014', 'eq-015', 'eq-017', 'eq-018', 'eq-019', 'eq-020', 'eq-022', 'eq-023'].forEach(id => Object.assign(equipos[id], { verificadoEn: dias(-20), verificadoPor: SOPORTE }));
    Object.assign(equipos['eq-014'], { fechaCompra: dias(-500), garantiaHasta: dias(230), proveedor: PROV[0], costo: 3300000 });
    Object.assign(equipos['eq-015'], { fechaCompra: dias(-420), garantiaHasta: dias(10), proveedor: PROV[1], costo: 2700000 });
    Object.assign(equipos['eq-016'], { fechaCompra: dias(-300), garantiaHasta: dias(65), proveedor: PROV[0], costo: 1250000 });
    Object.assign(equipos['eq-018'], { fechaCompra: dias(-600), garantiaHasta: dias(130), proveedor: PROV[1], costo: 2100000 });
    Object.assign(equipos['eq-023'], { fechaCompra: dias(-360), garantiaHasta: dias(5), proveedor: PROV[0], costo: 2400000 });

    // ---------- ACTAS (virtuales, como la hoja «Entrega de equipos y herramientas») ----------
    // Las llena el Encargado con la persona, que firma en la pantalla; la devolución se anota en la misma acta.
    // Le llegan a Soporte para revisarlas. Las firmas son garabatos inventados.
    const FIRMAS = ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAWgAAAB4AQAAAAD3P1VXAAADFklEQVR42u1YsY7TQBB9u2fJqS4W1RURccEHUAbp0FkI6Vo+gU+4kuKkM6K5AglKSiSa+wsc7iSuQnwBJOQkKJCwIwoHfDsUM3Z27U3QlSBvkfXGz+M3M29mN1GEGwyNHt2je3SP7tH/F/rbVrRJnRvFaCv6dyYXOX+a7UxmMr8CAKjPPnpUj3zIswmJiOg8p+6wbJc8LYXwIN3GpDgW2sz/Atk2JtMpz08LIiIKqzGvU4vJGn0+5zlk9NCwHwYnPt4XEQDgehACAEWKv/61IYIhAKC6W6+fcEpN5kOfSsKTIAVgYlQAgIXXdn06eNMELgEABF60iYIUAJ5DZ4y9DQC4VDMPuop5jmSZblcsv5hi1MaGAICXXnTZNSbfHHnQufBd3x7Iu3y2567dFRBkNkUX/U5Ck3QIlR500HiHiXXLfVq3UlmPJZqnRx7FDonGRFQS0XsiWlCzXnQ1SJETKjuCLSYrAHaFj6ziXwG7Ht6xa+XKaRc2OkiBKmni3IyJ1Ta6nW3i0dGDukoctC2TXQCX4nzgeKsB6GzNb+l6a/a8TFQrDZbzQdZBf2lFsS6MpNt9xkTPiGguOSwljwVfmnEnl4EUy5WHTd5hciqpFo4Uc4NZiUs22i4Wz3jStk0R2PlTzq1JmN3SrQhBG9kdyCfCfeC7hZ6wqHSrnWhx+jrCJ8d2lQBQOYwjRXE5LmuY7lQqoDOWohK5jI9xYaFH+Jgyz8rJXS3X+7UHXNh0KJItHXGl0tfik4GFprXUUqyLvUniXhZZ6Og4FokWTqEl0teCD7GFHpzVdF870ShFlfqnrcFKukpR7hAR0Qvi/WxRHfCN2YmlQb1TJ3jfyaWRENHIjom6A2cfZtkAVKbAXKnGmrabYChteSJ8oyOl1AERwaoC4JGvF02TQLV+BzsbXPCQszOq7inggK7DjacCIqr4aJJCcWzM4ebzCaD3UCil6OsP3odV+9DhbrWpCgnAMufdD2ebmMwA0FvJ0pT8o/E6j6xt5Fb1l9OjBUY4utFZ8/EGtPL9D2H0TdD92b5H9+ge/U+j/wARzwHUvuhttwAAAABJRU5ErkJggg==',
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAWgAAAB4AQAAAAD3P1VXAAACzElEQVR42u2YsW7bMBCGf8pCrQKF7aFAPRi10b5ARg8FrAfoQ/QRsnRNmKBAs8UP0QdRiwL12EeQCz+A7MkGFF6Hn5JISk7aoegiLgrJ747H492RjhL8RYvQ0z3d0z3d0z39P+gP3njGT3iHiW1mLE7Lhvzi2h2VliUpVZ86Vde0OXJ+AwAYFxoAzFXWTZdWiErXLx7f5fEdhS40xzMAKPU5n1zx8x4AsHjCg3sCx9sMgEABAE4q76Z/jQEARdXP/+QstyoHYOhHHM7RcaIB4FvVv3SgvEVvrJCna0ehLy16Qu4Ol47n7Nk86DBO5mbFaLkXkaPIDxER9mQ6DuPEeniCJWD9BwBLABjuY98SAZ1hvU5pmQTbjPzYa1oJwFhNi1lAG/qsTDFz/FwFwKAMdOvKBNtGjWz7dEq7IY1RM2llTRrS1gv76lTcBdu6jwgWHTayTZRHLeGhNzDq1H3ghDUhAWLdUWza1Sdu4sPKnlr0rolEHZrfqTuYyOoobtN2Yk1s3dil3QxydMeeCSp3hRxaUE1IqzJEmZtPEQDjFhyovBKqZHOPLusJ48Rtk8aJR8e1Uj84TMrBLNylVVpqFqC0yjGbfS4d5dRXr20Yw6XmoPbOGcXNJ2nidhn6ZeHpVlZ6yfC3WfW6SnoJzvLj+MHpGZogjKbSTfCIJT4CgBkr7IJLTLxdOHSa2uEYAMYUSvSBBjkXRAQAz9kXTY/rrVsEnTpA+g3/nmYJACRZRG/tuFIYsS+tN39mxL6Dp8CV9t2ZNjhOiNGwYsMgyZ2wci/mm7mIiAEL8OBeROQBCeYV4NHFimPzSrYAsPp85p63F/Caz4m3W/VKxOR3HW8IERGpXwwlgIuViIgZOY8Ln2bLASUiJe2K5o/QgN2kGCu7OmP3SSl1LVJ4ZXca1DG2rykGXT/unzm5qmogXzz9ClP9/wp6uqd7uqf/Gf0bp0nBKAiT+AMAAAAASUVORK5CYII=',
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAWgAAAB4AQAAAAD3P1VXAAADNklEQVR42u2XsY7jVBSGPzsWcbFKIkACoUhxgQQPQDEVY/EizCOEfkUMWontdt9gRcdbYGCkmSeg9sAUFKtVMlvgLOb+FDc3Pk7sGbYDKa58x59P/nv+c871ROItrpgTfaJP9Ik+0f9Nunor+od76ejgbEhrgJfvPxDbS1ADwK8PKfES3vhFaQg3rLu+AGBl/vRXYRbaXSNJUvVakly60v6qz9v7EFszv2kH4GZlK6vuUeK8vN8AaD4G4M8cYFP16P4UgMSH+6ICWF8f+hXo5hyA6zEA36wBvn8MEC9bOgnJeGJCbKYAfFsBXKbHOVk3K0la1JL0i55JctONJE2vjnMS7W6SAig5A5gNenlHCSiz8vxiNu/JSWT2/pQ54HLaAIfOrwGXx61T4BM0OaZvg2flgVSXqy/2Y6ApdoIn7YK06KE/H+yY8oi+ZgFsiSpw+U5xUkBTJFVP7FlxEHIbkHUPbQ32Ju3eieoj+nmwZGkexeV+/4ex4xLu/G2xNwCA/N5Z1RCiAnehAgK9BWVEhy/dhptJX2yfqDNTNVFl3gl0m4DbXnfSw9guN9nYBsNCw3TouLxnUKb3zu+5TfsSSqt0RzcFnJkf94b1dlpUPXgo1J3Y230bTvaO+nTOIC55aehlsLC98tCQhR3L8d7frtTabDkK89HmZDKougrtE3t5rYnjME5cDpOwm2S4Bm2K5Pf11NBzroGxnTRzM1DagR/bg8h1qrzt0zdhHsUAKp73dKRf5MCXzsb+sPSPmtwU37b9uVmeGTr5Kdvr6xTkbvHoMjf0KDRq0Z/8uHs2vJAkd34jSQu9kLTR75K0aCRJTedsuOgkuuj2PzA67oYolJiZ78tuuVkvq8vWvjQUwyaK0uNzXtJiLElXbiWp1neSyoypAWTpZ1NJumo8PS5gcfXawkpsBc18hRSglEyC21ePhnreZQCu+TuK4q1TcfxVZunPADafpGNJo68zgMnPw99s+U0UffDHV41J25Nu6bdbKN5lIal+T5IaVpJUd1Jic/LjjXd5JEnOP6gXHTq2Q8G7nABEvmCTi0HdH9kx8U6nQAa+NYEq+9dfpqf/BE70iT7R/3/6H8WB1q/RBnFCAAAAAElFTkSuQmCC',
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAWgAAAB4AQAAAAD3P1VXAAADBUlEQVR42u2Yu47TQBSGv/EakmKVBIkKRbsWvMAWFEFCYPEC8AiUlBHVFit5KpYK8gAUW1JCRwVBXJSWN/CiFDRI2UDhIK8PhZ14xp5Nsg0SkqfIxfl8/M+5zVGUcInl0dAN3dAN3dD/hpZL0X/0pZSML/i8eri5Zl0REYlERNJ9qa2K7QTgfAww3ajk1xHAbwBOhxt1hwDfYoCrG21PA4CvAEw2+6QD0M41DDbRub0RAL1tIz8A0EZwz530CECC/EsfyPLfp9qmc6/RKqMWGJkTVGz/rFrNVzrTgOyObToOV0QWmv45ATio2PYmFT8W9/gzIHsQ2/SXIyALfb30Rr4WO4krB1ufRCSN0kgkkUREUklE5EyORSSRrpWD0t6r+Dw1M4dDW0mvLLKFcc+cvnmloLOgB6TaGwP4Ghb4hv67Fp3SXlOS82qehGUZzs0ULt73bFr7NcW5qg4wXWLecmdeDKBimBacua5v1asmxWvboueoGqliOysLOpc7dO+vVjumY4cwKayil0U3qnhwugyxuWZO27kLEvfTfb0qkpXticsbA4Mr6Vxmf1nuPbCbWhau6RB2wliR8nJHjGp6RtAvrKa6brtTKfcLz4ZBdTcDq7ctbDrNgHalVUFWxt+k98qu1LFaVa54XumaaehS2XLr7iaAr0sN5l6HRog9gLbWyxOvtcV5+RYgNiOXheDrBTAwwuAB+DHgzcoId1bNx2HbuwqO4lnuYWTTKgA4THVZGYmuNotSd2x2Pg0tZmVCGYHO6dcA98x2qSr5Y9KPAPYXRoJ+d6W3md89bZTXGFDxtBIB3zg/Tl44ritzIjJsq6eAivP8fA7AHaWidMdpO+8Rs9UxqQgP3sD5K/fJfXvVRbz315SK5GEIeI8vmpRE5PhUBPQHEZGX3fWTEqS3lIqyd2P3wGffDEFLRKQnIiKf99fYVkpF8jEAOMOaBlw+iTSw88NQFa6ZZjTAbg/gmTt7/eqFtvH0m/e3m5GfuIfgGn0lLNvUjdpR1PzH0dAN3dD/Af0XgAJg75VLhSsAAAAASUVORK5CYII='];
    function acta(numero, n, persona, proyecto, codigo, ids, otros, revision, extra) {
      const sede = equipos[ids[0][0]].sede, enc = encDeSede(sede);
      const eqs = ids.map(([id, obs]) => ({ id, serial: equipos[id].serial, tipo: equipos[id].tipo, marca: equipos[id].marca, modelo: equipos[id].modelo, cantidad: 1, obs: obs || '' }));
      return Object.assign({ numero, fecha: dias(n), persona, cedula: CED[persona], proyecto, codigoProyecto: codigo, sede, equipos: eqs, otros: otros.map(([nombre, cantidad]) => ({ nombre, cantidad })),
        firmaPersona: FIRMAS[numero % FIRMAS.length], encargado: enc, por: enc, porRol: 'equipos', en: iso(n, 9, 15), devoluciones: [],
        revision, revisadaPor: revision === 'pendiente' ? '' : 'Ángel Ortiz', revisadaEn: revision === 'pendiente' ? '' : iso(n, 15, 0), notaRevision: '' }, extra || {});
    }
    const dev = (n, ids, persona, obs) => ({ fecha: dias(n), equipos: ids, firma: FIRMAS[((ids.length + n + 9) % FIRMAS.length + FIRMAS.length) % FIRMAS.length], obs: obs || '', recibio: encDeSede(equipos[ids[0]].sede), en: iso(n, 10, 30) });
    const hojas = {
      ac1: acta(1, -60, 'Jorge Ibarra', 'Proyecto Costa Norte', 'PCN-01', [['eq-001']], [['Cargador', 1], ['Mouse', 1], ['Morral', 1]], 'ok'),
      ac2: acta(2, -35, 'Liliana Torres', 'Proyecto Ruta Alta', 'PRA-02', [['eq-004', 'Con funda']], [['Cargador', 1]], 'ok'),
      ac3: acta(3, -25, 'Camilo Suárez', 'Proyecto Costa Norte', 'PCN-01', [['eq-005']], [['Cable USB', 1]], 'problema', { notaRevision: 'La cédula no coincide con la del contrato. Hay que corregirla.' }),
      ac4: acta(4, -130, 'Liliana Torres', 'Proyecto Ruta Alta', 'PRA-02', [['eq-010']], [['Cargador', 1], ['Mouse', 1]], 'pendiente', { devoluciones: [dev(-9, ['eq-010'], 'Liliana Torres', 'DEMO-0010: una tecla floja')] }),
      ac5: acta(5, -45, 'Jorge Ibarra', 'Proyecto Costa Norte', 'PCN-01', [['eq-011']], [['Cargador', 1]], 'pendiente', { devoluciones: [dev(-1, ['eq-011'], 'Jorge Ibarra', 'DEMO-0011: no carga bien')] }),
      // Las actas de entrega que faltaban para los equipos que ya están asignados (así «Recibir» siempre encuentra su acta abierta).
      ac7: acta(7, -150, 'Paola Ríos', 'Proyecto Costa Norte', 'PCN-01', [['eq-002']], [['Cargador', 1]], 'ok'),
      ac8: acta(8, -90, 'Andrés Mendoza', 'Proyecto Ruta Alta', 'PRA-02', [['eq-003']], [['Cargador', 1]], 'ok'),
      ac9: acta(9, -50, 'Oscar Farfán', 'Proyecto Costa Norte', 'PCN-01', [['eq-006']], [['Cargador', 1]], 'ok'),
      ac6: acta(6, -170, 'Andrés Mendoza', 'Proyecto Ruta Alta', 'PRA-02', [['eq-012']], [['Cargador', 1], ['Morral', 1], ['Diadema', 1]], 'pendiente', { devoluciones: [dev(0, ['eq-012'], 'Andrés Mendoza', 'DEMO-0012: pantalla con una raya y se calienta')] })
    };
    // Actas de la historia ampliada: todas ya revisadas por Soporte (Ángel Ortiz). Las de los equipos que ya volvieron a bodega traen su devolución firmada.
    Object.assign(hojas, {
      ac10: acta(10, -160, 'Margaret Pulido', 'Proyecto Costa Norte', 'PCN-01', [['eq-014']], [['Cargador', 1], ['Mouse', 1], ['Morral', 1]], 'ok'),
      ac11: acta(11, -120, 'Milena Bermúdez', 'Proyecto Ruta Alta', 'PRA-02', [['eq-015']], [['Cargador', 1], ['Mouse', 1]], 'ok'),
      ac12: acta(12, -75, 'Viviana Ardila', 'Proyecto Ruta Alta', 'PRA-02', [['eq-016', 'Con funda']], [['Cargador', 1]], 'ok'),
      ac13: acta(13, -55, 'Elkin Bruno', 'Proyecto Costa Norte', 'PCN-01', [['eq-017']], [['Cargador', 1], ['Cable USB', 1]], 'ok'),
      ac14: acta(14, -110, 'Luis Humberto López', 'Proyecto Costa Norte', 'PCN-01', [['eq-018']], [['Cable HDMI', 1], ['Control remoto', 1]], 'ok', { devoluciones: [dev(-62, ['eq-018'], 'Luis Humberto López', 'DEMO-0018: la imagen salía oscura')] }),
      ac15: acta(15, -140, 'Viviana Ardila', 'Proyecto Ruta Alta', 'PRA-02', [['eq-020']], [['Cable USB', 1]], 'ok', { devoluciones: [dev(-100, ['eq-020'], 'Viviana Ardila', 'DEMO-0020: sin novedad')] }),
      ac16: acta(16, -45, 'Julio Flórez', 'Proyecto Costa Norte', 'PCN-01', [['eq-022', 'Con estuche']], [['Tarjeta de memoria', 1]], 'ok'),
      ac17: acta(17, -200, 'Camilo Suárez', 'Proyecto Costa Norte', 'PCN-01', [['eq-023']], [['Cargador', 1], ['Morral', 1]], 'ok', { devoluciones: [dev(-70, ['eq-023'], 'Camilo Suárez', 'DEMO-0023: pantalla rota')] }),
      // Actas recientes en las 3 sedes (últimos 14 días, versión 29): entregas y devoluciones ya revisadas para los informes semanales.
      ac18: acta(18, -4, 'Jorge Ibarra', 'Proyecto Costa Norte', 'PCN-01', [['eq-007']], [['Cargador', 1], ['Morral', 1]], 'ok', { devoluciones: [dev(-2, ['eq-007'], 'Jorge Ibarra', 'DEMO-0007: devuelto sin novedad')] }),
      ac19: acta(19, -3, 'Luis Humberto López', 'Proyecto Costa Norte', 'PCN-01', [['eq-018']], [['Cable HDMI', 1]], 'ok', { devoluciones: [dev(-1, ['eq-018'], 'Luis Humberto López', 'DEMO-0018: proyector devuelto limpio')] }),
      ac20: acta(20, -11, 'Viviana Ardila', 'Proyecto Ruta Alta', 'PRA-02', [['eq-020']], [['Cable USB', 1]], 'ok', { devoluciones: [dev(-9, ['eq-020'], 'Viviana Ardila', 'DEMO-0020: copias guardadas')] }),
      ac21: acta(21, -5, 'Camilo Suárez', 'Proyecto Costa Norte', 'PCN-01', [['eq-023']], [['Cargador', 1]], 'ok', { devoluciones: [dev(-2, ['eq-023'], 'Camilo Suárez', 'DEMO-0023: devuelto después de brigada')] })
    });
    // ---------- AGENDA DE EQUIPOS (mantenimientos y backups que Soporte o la Jefe le programan al Encargado) ----------
    function tarea(equipoId, tipo, n, nota, pidio, pidioRol, estado, extra) {
      return Object.assign({ equipoId, serial: equipos[equipoId].serial, sede: equipos[equipoId].sede, tipo, fecha: dias(n), nota, pidio, pidioRol, estado, hechaPor: '', hechaEn: '', resultado: '', en: iso(Math.min(n, 0) - 3, 10, 0) }, extra || {});
    }
    const tareasEq = {
      'ta-001': tarea('eq-002', 'mantenimiento', -3, 'La batería dura poco: revisarla y limpiar el equipo', 'Ángel Ortiz', 'soporte', 'pendiente'),
      'ta-002': tarea('eq-004', 'backup', 2, 'Copiar las fotos de las reuniones antes de que se llene', 'Carolina Castillo', 'jefe', 'pendiente'),
      'ta-003': tarea('eq-008', 'mantenimiento', -60, 'Limpiar el cabezal antes de guardarla', 'Ángel Ortiz', 'soporte', 'hecha', { hechaPor: 'Fabián Barbosa', hechaEn: iso(-60, 16, 0), resultado: 'Cabezal limpio y tanques revisados' }),
      // Historia ampliada: tareas repartidas por sede (Bogotá, Riohacha y Guamal), con al menos una pendiente para Kevin y una para Mónica.
      'ta-004': tarea('eq-014', 'backup', -40, 'Copiar los informes antes de las visitas de campo', 'Ángel Ortiz', 'soporte', 'hecha', { hechaPor: ENC_R, hechaEn: iso(-40, 16, 0), resultado: 'Copia terminada y revisada' }),
      'ta-005': tarea('eq-018', 'mantenimiento', -60, 'Cambiar la lámpara: la imagen sale oscura', 'Carolina Castillo', 'jefe', 'hecha', { hechaPor: ENC_R, hechaEn: iso(-60, 15, 0), resultado: 'Lámpara nueva y lente limpio' }),
      'ta-006': tarea('eq-023', 'mantenimiento', -68, 'Cambiar la pantalla antes de volver a entregarlo', 'Ángel Ortiz', 'soporte', 'hecha', { hechaPor: ENC_G, hechaEn: iso(-68, 16, 30), resultado: 'Pantalla nueva instalada' }),
      'ta-007': tarea('eq-015', 'mantenimiento', 1, 'Revisar que la batería nueva esté cargando bien', 'Ángel Ortiz', 'soporte', 'pendiente'),
      'ta-008': tarea('eq-022', 'backup', 3, 'Copiar las fotos de las últimas reuniones de Guamal', 'Carolina Castillo', 'jefe', 'pendiente'),
      // Tareas hechas en los últimos 14 días en las 3 sedes (versión 29).
      'ta-009': tarea('eq-001', 'mantenimiento', -3, 'Limpieza preventiva y revisión de teclado', 'Ángel Ortiz', 'soporte', 'hecha', { hechaPor: 'Fabián Barbosa', hechaEn: iso(-3, 15, 30), resultado: 'Equipo limpio y teclado ajustado' }),
      'ta-010': tarea('eq-014', 'backup', -2, 'Copia semanal de fotos y registros de campo', 'Ángel Ortiz', 'soporte', 'hecha', { hechaPor: ENC_R, hechaEn: iso(-2, 16, 0), resultado: 'Copia completa en disco externo' }),
      'ta-011': tarea('eq-022', 'mantenimiento', -5, 'Revisión de lente, batería y limpieza general', 'Carolina Castillo', 'jefe', 'hecha', { hechaPor: ENC_G, hechaEn: iso(-5, 14, 30), resultado: 'Cámara revisada y lista para campo' }),
      'ta-012': tarea('eq-003', 'mantenimiento', -10, 'Actualización de antivirus y limpieza preventiva', 'Ángel Ortiz', 'soporte', 'hecha', { hechaPor: 'Fabián Barbosa', hechaEn: iso(-10, 15, 0), resultado: 'Antivirus al día y limpieza hecha' }),
      'ta-013': tarea('eq-019', 'mantenimiento', -9, 'Limpieza de rodillos y prueba de impresión', 'Carolina Castillo', 'jefe', 'hecha', { hechaPor: ENC_G, hechaEn: iso(-9, 16, 0), resultado: 'Impresión limpia sin atascos' })
    };

    // Correo (inventado) de una persona de prueba por su rol y nombre; vacío si no es una de ellas. Los pedidos y las compras llevan el correo de quien los pidió (pideCorreo):
    // así quien solo pide material lee solo lo suyo (lo hacen cumplir las reglas).
    const correoDe = (rol, nombre) => { const p = window.DEMO.PERSONAS.find(x => x.rol === rol && x.nombre === nombre); return p ? p.correo : ''; };
    // ---------- COMPRAS ----------
    // Rol de quien pide (sirve para que nadie autorice su propio pedido). Mismos nombres de personas.js.
    // Autorizal Coordinador de compras (Mauricio G.); lo que pide ella y lo que vale más de 5 millones lo autoriza el Gerente general (Oscar M.). Compra Fredy y recibe Andrés.
    const ROL_DE = { 'Oscar Muñoz': 'gerente', 'Carolina Castillo': 'jefe', 'Mauricio Giraldo': 'coordcompras', 'Fredy Torres': 'compras', 'Ángel Ortiz': 'soporte', 'Wilson Muñoz': 'carros', 'Oscar Farfán': 'conductor', 'Andrés Beltrán': 'asistente' };
    function compra(que, cantidad, unidad, categoria, valorAprox, paraQue, pide, autoriza, estado, extra) {
      return Object.assign({
        que, cantidad, unidad, categoria, valorAprox, paraQue, pide, pideRol: ROL_DE[pide] || '', pideCorreo: correoDe(ROL_DE[pide] || '', pide), autoriza, estado,
        proveedor: '', valorReal: 0, fechaPedido: '', fechaCompra: '', entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false, historial: []
      }, extra);
    }
    const compras = {
      'co-001': compra('Botas de seguridad', 10, 'pares', 'EPP', 850000, 'Para la cuadrilla de campo',
        'Andrés Beltrán', '', 'pedido', { fechaPedido: dias(-1), articuloId: 'ar-001' }),
      'co-002': compra('Mouse inalámbrico', 6, 'unidades', 'Accesorios', 180000, 'Para los portátiles de campo',
        'Carolina Castillo', '', 'pedido', { fechaPedido: dias(0), articuloId: 'ar-011' }),
      'co-003': compra('Resmas de papel carta', 8, 'resmas', 'Papelería', 224000, 'Para imprimir listas de asistencia',
        'Andrés Beltrán', 'Mauricio Giraldo', 'autorizado', { fechaPedido: dias(-4), articuloId: 'ar-013' }),
      'co-004': compra('Cámara web con micrófono', 2, 'unidades', 'Cómputo', 390000, 'Para reuniones con equipos remotos',
        'Mauricio Giraldo', 'Oscar Muñoz', 'rechazado',
        { fechaPedido: dias(-9), motivoRechazo: 'Ya hay cámaras en bodega, usa esas primero' }),
      'co-005': compra('Cables HDMI y adaptadores', 5, 'unidades', 'Accesorios', 140000, 'Para el proyector de las reuniones',
        'Andrés Beltrán', 'Mauricio Giraldo', 'comprado',
        { fechaPedido: dias(-12), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 152000, fechaCompra: dias(-8), articuloId: 'ar-010' }),
      'co-006': compra('Memorias USB de 64 GB', 10, 'unidades', 'Cómputo', 320000, 'Para entregar copias a los líderes',
        'Mauricio Giraldo', 'Oscar Muñoz', 'comprado',
        { fechaPedido: dias(-7), proveedor: 'Papelería Central', proveedorId: 'pv-papcentral', valorReal: 305000, fechaCompra: dias(-3) }),
      'co-007': compra('Chalecos reflectivos', 12, 'unidades', 'EPP', 420000, 'Para la cuadrilla de campo',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido',
        { fechaPedido: dias(-25), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 438000, fechaCompra: dias(-20), entregadoA: 'Jorge Ibarra', articuloId: 'ar-003' }),
      'co-008': compra('Garrafones de agua', 6, 'unidades', 'Refrigerios', 90000, 'Para la reunión de la semana pasada',
        'Un compañero (sin identificar)', '', 'sin-autorizar',
        { fechaPedido: dias(-5), proveedor: 'Distribuidora Agua Clara', proveedorId: 'pv-aguaclara', valorReal: 96000, fechaCompra: dias(-5) }),
      // Vale más de 5 millones: la Coordinadora ya la autorizó y falta el Gerente general.
      'co-009': compra('Portátiles para el equipo de campo', 2, 'unidades', 'Cómputo', 6800000, 'Para los dos proyectos nuevos',
        'Ángel Ortiz', '', 'por-gerente', { fechaPedido: dias(-2), autorizaJefe: 'Mauricio Giraldo' }),
      // Compras de hace uno o varios meses (ya recibidas), para que cada proveedor tenga historial y se vea si los precios suben.
      'co-010': compra('Chalecos reflectivos', 12, 'unidades', 'EPP', 380000, 'Para la cuadrilla de campo',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-75), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 396000, fechaCompra: dias(-70), entregadoA: 'Camilo Suárez' }),
      'co-011': compra('Cables HDMI y adaptadores', 5, 'unidades', 'Accesorios', 120000, 'Para el proyector de las reuniones',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-104), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 130000, fechaCompra: dias(-100), entregadoA: 'Andrés Beltrán' }),
      'co-012': compra('Resmas de papel carta', 8, 'resmas', 'Papelería', 210000, 'Para imprimir listas de asistencia',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-48), proveedor: 'Papelería Central', proveedorId: 'pv-papcentral', valorReal: 216000, fechaCompra: dias(-45), entregadoA: 'Paola Ríos' }),
      'co-013': compra('Mouse inalámbrico', 6, 'unidades', 'Accesorios', 170000, 'Para los portátiles de campo',
        'Carolina Castillo', 'Oscar Muñoz', 'recibido', { fechaPedido: dias(-84), proveedor: 'Tecnoventas Ejemplo S. A. S.', proveedorId: 'pv-tecnoventas', valorReal: 177000, fechaCompra: dias(-80), entregadoA: 'Jorge Ibarra' }),
      'co-014': compra('Teclados USB', 5, 'unidades', 'Accesorios', 210000, 'Para reponer los que se dañaron',
        'Ángel Ortiz', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-44), proveedor: 'Equipos del Caribe Ejemplo', proveedorId: 'pv-eqcaribe', valorReal: 225000, fechaCompra: dias(-40), entregadoA: 'Ángel Ortiz' }),
      // Historia ampliada (versión 25): 8 compras más, en todas las fases. Piden quienes pueden pedir compras; las autoriza Mauricio (Coordinador de compras);
      // compra Fredy (Compras) y recibe otra persona (Andrés en Bodega o la Jefe). Las recibidas con artículo dejan su entrada en la bodega (movimientos).
      'co-015': compra('Botas de seguridad talla 42', 10, 'pares', 'EPP', 850000, 'Para reponer las botas de la cuadrilla',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-125), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 870000, fechaCompra: dias(-118), articuloId: 'ar-002' }),
      'co-016': compra('Mouse inalámbrico', 10, 'unidades', 'Accesorios', 300000, 'Para los portátiles nuevos',
        'Carolina Castillo', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-108), proveedor: 'Tecnoventas Ejemplo S. A. S.', proveedorId: 'pv-tecnoventas', valorReal: 310000, fechaCompra: dias(-100), articuloId: 'ar-011' }),
      'co-017': compra('Botas de seguridad talla 40', 10, 'pares', 'EPP', 850000, 'Para la bodega de Bogotá',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-106), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 880000, fechaCompra: dias(-100), articuloId: 'ar-019', recibioPor: 'Carolina Castillo' }),
      'co-018': compra('Guantes de vaqueta', 20, 'pares', 'EPP', 240000, 'Para la cuadrilla nueva de campo',
        'Andrés Beltrán', 'Mauricio Giraldo', 'comprado', { fechaPedido: dias(-6), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 252000, fechaCompra: dias(-3), articuloId: 'ar-004' }),
      'co-019': compra('Jabón líquido', 6, 'galones', 'Aseo', 132000, 'Para las sedes de Guamal',
        'Fredy Torres', 'Mauricio Giraldo', 'autorizado', { fechaPedido: dias(-2), articuloId: 'ar-014' }),
      'co-020': compra('Extensiones eléctricas de 5 m', 6, 'unidades', 'Eléctricos', 192000, 'Para las salas nuevas',
        'Carolina Castillo', 'Mauricio Giraldo', 'rechazado', { fechaPedido: dias(-34), motivoRechazo: 'Hay 8 extensiones en bodega; usa esas primero', articuloId: 'ar-007' }),
      'co-021': compra('Papel higiénico', 8, 'paquetes', 'Aseo', 192000, 'Para las sedes de Guamal',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-84), proveedor: 'Distribuidora Agua Clara', proveedorId: 'pv-aguaclara', valorReal: 188000, fechaCompra: dias(-80), articuloId: 'ar-015' }),
      'co-022': compra('Cascos de seguridad', 6, 'unidades', 'EPP', 168000, 'Para la cuadrilla nueva de campo',
        'Fredy Torres', '', 'pedido', { fechaPedido: dias(-1), articuloId: 'ar-005' }),
      // Compras recibidas en los últimos 14 días en las 3 bodegas (versión 29, para informes semanales).
      'co-023': compra('Tapabocas', 6, 'cajas', 'EPP', 108000, 'Reposición semanal para visitas de campo en Riohacha',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-5), proveedor: 'Ferretería El Faro', proveedorId: 'pv-elfaro', valorReal: 108000, fechaCompra: dias(-3), articuloId: 'ar-006', recibioPor: 'Daniela Gómez' }),
      'co-024': compra('Papel higiénico', 6, 'paquetes', 'Aseo', 144000, 'Reposición semanal para la sede de Guamal',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-4), proveedor: 'Distribuidora Agua Clara', proveedorId: 'pv-aguaclara', valorReal: 144000, fechaCompra: dias(-2), articuloId: 'ar-015', recibioPor: 'Jhon Ruiz' }),
      'co-025': compra('Vasos desechables', 6, 'paquetes', 'Cafetería', 42000, 'Reposición para reuniones en Bogotá',
        'Andrés Beltrán', 'Mauricio Giraldo', 'recibido', { fechaPedido: dias(-12), proveedor: 'Distribuidora Agua Clara', proveedorId: 'pv-aguaclara', valorReal: 42000, fechaCompra: dias(-10), articuloId: 'ar-017' })
    };
    // ---------- PROVEEDORES (todo inventado: NIT con su dígito de verificación bien calculado, teléfonos y correos de ejemplo) ----------
    const proveedores = {
      'pv-elfaro': { nombre: 'Ferretería El Faro', nit: '900000001-2', contacto: 'Marta Ejemplo', telefono: '300 000 0001', correo: 'ventas.elfaro@example.com', nota: 'Entrega en 2 días. Fía a 30 días.' },
      'pv-papcentral': { nombre: 'Papelería Central', nit: '900000003-7', contacto: 'Luis Ejemplo', telefono: '300 000 0003', correo: 'pedidos.papeleriacentral@example.com', nota: 'Descuento si se compran más de 5 resmas.' },
      'pv-aguaclara': { nombre: 'Distribuidora Agua Clara', nit: '', contacto: 'Rosa Ejemplo', telefono: '300 000 0005', correo: '', nota: 'Reparte los martes y los viernes. Todavía sin NIT anotado.' },
      'pv-tecnoventas': { nombre: 'Tecnoventas Ejemplo S. A. S.', nit: '900000011-6', contacto: 'Carlos Ejemplo', telefono: '300 000 0007', correo: 'comercial.tecnoventas@example.com', nota: 'Da garantía de un año en los equipos.' },
      'pv-eqcaribe': { nombre: 'Equipos del Caribe Ejemplo', nit: '900000009-0', contacto: '', telefono: '300 000 0009', correo: '', nota: '' }
    };
    Object.values(proveedores).forEach(v => Object.assign(v, { por: 'Fredy Torres', porRol: 'compras', en: dias(-110) }));
    // Historial de cada compra (cómo va), armado según su estado. Las horas son de oficina y nunca quedan en el futuro.
    const desfase = f => Math.round((new Date(f + 'T12:00:00') - new Date(dias(0) + 'T12:00:00')) / 86400000);
    Object.values(compras).forEach(c => {
      const h = [];
      const paso = (fecha, hora, texto, por) => h.push({ fecha: iso(desfase(fecha), hora, 0), texto, por });
      if (c.estado === 'sin-autorizar') paso(c.fechaCompra, 10, `Compró en ${c.proveedor} sin pedir autorización`, c.pide);
      else paso(c.fechaPedido, 9, 'Pidió la compra', c.pide);
      if (c.estado === 'por-gerente') paso(c.fechaPedido, 15, 'Autorizó y la pasó al Gerente general (vale más de 5.000.000)', c.autorizaJefe);
      if (['autorizado', 'comprado', 'recibido'].includes(c.estado)) paso(c.fechaPedido, 15, 'Autorizó la compra', c.autoriza);
      if (c.estado === 'rechazado') paso(c.fechaPedido, 16, `Rechazó la compra: ${c.motivoRechazo}`, c.autoriza);
      if (['comprado', 'recibido'].includes(c.estado)) paso(c.fechaCompra, 11, `Compró en ${c.proveedor}`, 'Fredy Torres');
      if (c.estado === 'recibido') paso(c.fechaCompra, 16, c.articuloId ? 'Recibido en bodega' : `Entregado a ${c.entregadoA}`, c.recibioPor || 'Andrés Beltrán');
      c.historial = h;
    });

    // ---------- ARTÍCULOS DE BODEGA ----------
    function articulo(nombre, categoria, unidad, cantidad, minimo, maximo, ubicacion, costo, proveedor, bodega) {
      return { nombre, categoria, unidad, cantidad, minimo, maximo, ubicacion, costo, proveedor, bodega };
    }
    const articulos = {
      'ar-001': articulo('Botas de seguridad talla 40', 'EPP', 'pares', 0, 4, 16, 'Estante A1', 85000, 'Ferretería El Faro', 'Riohacha'),
      'ar-002': articulo('Botas de seguridad talla 42', 'EPP', 'pares', 6, 4, 16, 'Estante A1', 85000, 'Ferretería El Faro', 'Riohacha'),
      'ar-003': articulo('Chalecos reflectivos', 'EPP', 'unidades', 15, 5, 25, 'Estante A2', 35000, 'Ferretería El Faro', 'Riohacha'),
      'ar-004': articulo('Guantes de vaqueta', 'EPP', 'pares', 10, 6, 30, 'Estante A2', 12000, 'Ferretería El Faro', 'Riohacha'),
      'ar-005': articulo('Cascos de seguridad', 'EPP', 'unidades', 9, 4, 15, 'Estante A3', 28000, 'Ferretería El Faro', 'Riohacha'),
      'ar-006': articulo('Tapabocas', 'EPP', 'cajas', 7, 3, 12, 'Estante A3', 18000, 'Distribuidora Costa Salud', 'Riohacha'),
      'ar-007': articulo('Extensión eléctrica de 5 m', 'Eléctricos', 'unidades', 8, 3, 12, 'Estante B1', 32000, 'Tecnoguajira Suministros', 'Riohacha'),
      'ar-008': articulo('Multitoma de 6 puestos', 'Eléctricos', 'unidades', 5, 2, 10, 'Estante B1', 25000, 'Tecnoguajira Suministros', 'Riohacha'),
      'ar-009': articulo('Cinta aislante', 'Eléctricos', 'rollos', 12, 5, 30, 'Estante B2', 4000, 'Tecnoguajira Suministros', 'Riohacha'),
      'ar-010': articulo('Cable HDMI de 2 m', 'Cómputo', 'unidades', 2, 3, 10, 'Estante C1', 28000, 'Tecnoguajira Suministros', 'Riohacha'),
      'ar-011': articulo('Mouse inalámbrico', 'Cómputo', 'unidades', 7, 3, 15, 'Estante C1', 30000, 'Tecnoguajira Suministros', 'Riohacha'),
      'ar-012': articulo('Tóner para impresora', 'Papelería', 'unidades', 1, 2, 6, 'Estante C2', 185000, 'Papelería Central', 'Riohacha'),
      'ar-013': articulo('Resmas de papel carta', 'Papelería', 'resmas', 3, 5, 20, 'Estante C3', 28000, 'Papelería Central', 'Guamal'),
      'ar-014': articulo('Jabón líquido', 'Aseo', 'galones', 4, 2, 8, 'Estante D1', 22000, 'Distribuidora Agua Clara', 'Guamal'),
      'ar-015': articulo('Papel higiénico', 'Aseo', 'paquetes', 10, 4, 20, 'Estante D1', 24000, 'Distribuidora Agua Clara', 'Guamal'),
      'ar-016': articulo('Café molido', 'Cafetería', 'paquetes', 0, 4, 12, 'Estante D2', 16000, 'Distribuidora Agua Clara', 'Bogotá'),
      'ar-017': articulo('Vasos desechables', 'Cafetería', 'paquetes', 8, 3, 15, 'Estante D2', 7000, 'Distribuidora Agua Clara', 'Bogotá'),
      'ar-018': articulo('Linterna recargable', 'Herramientas', 'unidades', 5, 2, 8, 'Estante E1', 38000, 'Ferretería El Faro', 'Bogotá'),
      // Las mismas botas talla 40 que están agotadas en Riohacha, pero en la bodega de Bogotá (para ver «entregar desde otra bodega»), y tapabocas en Guamal (llegaron por traslado).
      'ar-019': articulo('Botas de seguridad talla 40', 'EPP', 'pares', 10, 4, 16, 'Estante A1', 85000, 'Ferretería El Faro', 'Bogotá'),
      'ar-020': articulo('Tapabocas', 'EPP', 'cajas', 2, 1, 6, 'Estante D3', 18000, 'Distribuidora Costa Salud', 'Guamal')
    };

    const campo = [
      ['camisa', 'Camisa talla M', 'EPP', 'unidades', 32000],
      ['gorra', 'Gorra de campo', 'EPP', 'unidades', 13000],
      ['impermeable', 'Impermeable', 'EPP', 'unidades', 38000],
      ['libreta', 'Libreta', 'Papelería', 'unidades', 6000],
      ['lapicero', 'Lapicero', 'Papelería', 'unidades', 2000],
      ['bloqueador', 'Bloqueador solar', 'EPP', 'unidades', 26000],
      ['repelente', 'Repelente', 'EPP', 'unidades', 22000]
    ];
    campo.forEach(([id, nombre, categoria, unidad, costo]) => {
      articulos['ar-kit-' + id] = articulo(nombre, categoria, unidad, 30, 8, 50, 'Estante de kits', costo, 'Suministros de ejemplo', 'Riohacha');
      articulos['ar-kit-' + id].ultimoConteo = dias(0);
    });
    const kit = (nombre, descripcion, items) => ({ nombre, descripcion, activo: true, por: 'jefe.carolina.castillo@example.com',
      en: iso(-5, 9, 0), lineas: items.map(([articuloId, cantidad]) => ({ articuloId, cantidad })) });
    const kits = {
      'kit-campo': kit('Kit de campo por persona', 'Ropa, protección y útiles para el trabajo en campo.',
        [['ar-kit-camisa', 1], ['ar-kit-gorra', 1], ['ar-002', 1], ['ar-kit-impermeable', 1], ['ar-kit-libreta', 1], ['ar-kit-lapicero', 2], ['ar-kit-bloqueador', 1], ['ar-kit-repelente', 1]]),
      'kit-reunion': kit('Kit de papelería de reunión', 'Útiles para tomar notas y registrar la reunión.',
        [['ar-kit-libreta', 1], ['ar-kit-lapicero', 2]])
    };

    // Códigos de ejemplo (inventados; algunos artículos no tienen, porque es opcional) y fecha del último conteo (días atrás).
    // Con eso la tarjeta «Te toca contar hoy» muestra algunos artículos al día y otros que ya les toca.
    const CODIGOS = { 'ar-001': 'BOT040', 'ar-002': 'BOT042', 'ar-003': 'CHA001', 'ar-004': 'GUA001', 'ar-005': 'CAS001', 'ar-006': 'TAP001', 'ar-007': 'EXT005', 'ar-008': 'MUL006', 'ar-009': 'CIN001',
      'ar-010': 'HDM002', 'ar-011': 'MOU001', 'ar-012': 'TON001', 'ar-013': '7700000000013' };
    Object.entries(CODIGOS).forEach(([id, c]) => { articulos[id].codigo = c; });
    const CONTEOS = { 'ar-001': -45, 'ar-002': -200, 'ar-003': -100, 'ar-004': -20, 'ar-005': -3, 'ar-006': -30, 'ar-007': -30, 'ar-008': -30, 'ar-009': -30, 'ar-010': -190, 'ar-011': -30,
      'ar-013': -10, 'ar-014': -60, 'ar-015': -30, 'ar-016': -30, 'ar-017': -30, 'ar-018': -30, 'ar-019': -30, 'ar-020': -30 };
    Object.entries(CONTEOS).forEach(([id, n]) => { articulos[id].ultimoConteo = dias(n); });

    // ---------- MOVIMIENTOS DE BODEGA ----------
    const MOTIVO_SO7 = 'En Guamal no hay linternas: se mandó desde Bogotá';
    // El saldo de cada movimiento es la cantidad del artículo justo después de registrarlo.
    function mov(articuloId, tipo, motivo, cantidad, saldo, persona, proyecto, fecha, nota, extra) {
      return Object.assign({
        articuloId, articulo: articulos[articuloId].nombre, tipo, motivo, cantidad, saldo, persona, proyecto,
        por: 'Andrés Beltrán', porRol: 'asistente', fecha, nota, compraId: '', solicitudId: '',
        // Cada movimiento guarda la bodega cuya cantidad cambió (la de su artículo).
        bodega: articulos[articuloId].bodega,
        // Kárdex con plata: cada unidad al costo del artículo (la demo no tiene historia de precios).
        costoUnit: articulos[articuloId].costo, valor: Math.abs(cantidad) * articulos[articuloId].costo, valorSaldo: saldo * articulos[articuloId].costo
      }, extra);
    }
    const movimientos = {
      'mo-001': mov('ar-001', 'entrada', 'inicial', 6, 6, '', '', iso(-28, 8, 30), 'Existencias al empezar el inventario'),
      'mo-002': mov('ar-003', 'entrada', 'inicial', 5, 5, '', '', iso(-28, 8, 40), 'Existencias al empezar el inventario'),
      'mo-003': mov('ar-004', 'entrada', 'inicial', 14, 14, '', '', iso(-28, 8, 50), 'Existencias al empezar el inventario'),
      'mo-004': mov('ar-005', 'entrada', 'inicial', 10, 10, '', '', iso(-28, 9, 0), 'Existencias al empezar el inventario'),
      'mo-005': mov('ar-013', 'entrada', 'inicial', 10, 10, '', '', iso(-28, 9, 10), 'Existencias al empezar el inventario'),
      'mo-006': mov('ar-014', 'entrada', 'inicial', 6, 6, '', '', iso(-28, 9, 20), 'Existencias al empezar el inventario'),
      'mo-007': mov('ar-003', 'entrada', 'compra', 12, 17, 'Ferretería El Faro', '', iso(-18, 10, 15), 'Llegó la compra de chalecos',
        { compraId: 'co-007' }),
      'mo-008': mov('ar-003', 'salida', 'entrega', 2, 15, 'Jorge Ibarra', 'Proyecto Costa Norte', iso(-14, 14, 0), 'Para el trabajo de campo'),
      'mo-009': mov('ar-014', 'salida', 'dano', 2, 4, '', '', iso(-12, 11, 30), 'Los galones llegaron con el empaque roto'),
      'mo-010': mov('ar-013', 'salida', 'entrega', 7, 3, 'Paola Ríos', 'Proyecto Costa Norte', iso(-10, 9, 45), 'Para imprimir las listas de asistencia'),
      'mo-011': mov('ar-001', 'salida', 'entrega', 6, 0, 'Andrés Mendoza', 'Proyecto Ruta Alta', iso(-9, 15, 10), 'Botas para la cuadrilla de la ruta alta'),
      'mo-012': mov('ar-004', 'salida', 'entrega', 4, 10, 'Jorge Ibarra', 'Proyecto Costa Norte', iso(-6, 10, 0), 'Guantes para el trabajo de campo',
        { solicitudId: 'so-004' }),
      'mo-013': mov('ar-005', 'ajuste', 'conteo', -1, 9, '', '', iso(-3, 16, 20), 'Conteo físico: faltaba un casco en el estante'),
      // Un pedido para Guamal que se atendió con una linterna de Bogotá: la salida queda en la bodega que la tenía.
      // Es de hace 95 días a propósito: así queda fuera de los 90 días de la clase ABC y no la cambia.
      'mo-014': mov('ar-018', 'salida', 'entrega', 1, 5, 'Julio Flórez', 'Proyecto Costa Norte', iso(-95, 10, 20), 'Pedido para Guamal: salió de Bogotá',
        { solicitudId: 'so-007', bodega: 'Bogotá', bodegaPedida: 'Guamal', motivoBodega: MOTIVO_SO7 }),
      // Traslado de 2 cajas de tapabocas de Riohacha a Guamal (cada bodega con su movimiento).
      'mo-015': mov('ar-006', 'salida', 'traslado', 2, 7, '', '', iso(-20, 9, 30), 'Traslado a Guamal: para la sede de Guamal',
        { trasladoId: 'tr-demo1', bodega: 'Riohacha', bodegaOtra: 'Guamal' }),
      'mo-016': mov('ar-020', 'entrada', 'traslado', 2, 2, '', '', iso(-20, 9, 30), 'Traslado desde Riohacha: para la sede de Guamal',
        { trasladoId: 'tr-demo1', bodega: 'Guamal', bodegaOtra: 'Riohacha' })
    };

    // ---------- SOLICITUDES DE MATERIAL ----------
    function solicitud(articuloId, cantidad, pide, pideRol, paraQue, proyecto, estado, fecha, extra) {
      return Object.assign({
        articuloId, articulo: articulos[articuloId].nombre, cantidad, pide, pideRol, pideCorreo: correoDe(pideRol, pide), paraQue, proyecto, estado, fecha,
        // Para qué bodega se pidió (la de su artículo, salvo que se diga otra).
        bodega: articulos[articuloId].bodega,
        entregadaPor: '', fechaEntrega: '', motivo: ''
      }, extra);
    }
    const solicitudes = {
      'so-001': solicitud('ar-003', 2, 'Oscar Farfán', 'conductor', 'Para el viaje a la Comunidad Ejemplo Norte',
        'Proyecto Costa Norte', 'pendiente', iso(-1, 16, 30)),
      'so-002': solicitud('ar-018', 1, 'Wilson Muñoz', 'carros', 'Para revisar los carros de noche',
        'Proyecto Costa Norte', 'pendiente', iso(-1, 17, 5)),
      'so-003': solicitud('ar-002', 8, 'Jorge Ibarra', '', 'Botas para la cuadrilla nueva de campo',
        'Proyecto Costa Norte', 'pendiente', iso(-3, 9, 20)),
      'so-004': solicitud('ar-004', 4, 'Jorge Ibarra', '', 'Guantes para el trabajo de campo',
        'Proyecto Costa Norte', 'entregada', iso(-7, 15, 0), { entregadaPor: 'Andrés Beltrán', fechaEntrega: iso(-6, 10, 0) }),
      'so-005': solicitud('ar-017', 20, 'Andrés Mendoza', '', 'Para una reunión con la comunidad',
        'Proyecto Ruta Alta', 'rechazada', iso(-4, 11, 15), { motivo: 'Es mucho para una sola reunión, pide máximo 5 paquetes' }),
      // Botas talla 40 para Riohacha: allá están agotadas y en Bogotá hay 10 (se puede entregar desde Bogotá con su motivo).
      'so-006': solicitud('ar-001', 4, 'Elkin Bruno', 'logistica', 'Botas para el personal de logística',
        'Proyecto Costa Norte', 'pendiente', iso(-1, 10, 40), { bodega: 'Riohacha' }),
      // Pedido para Guamal que se entregó desde Bogotá (la linterna de Bogotá, ar-018). Su movimiento es mo-014.
      'so-007': solicitud('ar-018', 1, 'Julio Flórez', 'logistica', 'Linterna para el trabajo de noche en Guamal',
        'Proyecto Costa Norte', 'entregada', iso(-96, 9, 0), { bodega: 'Guamal', entregadaPor: 'Andrés Beltrán', fechaEntrega: iso(-95, 10, 20),
          bodegaSurte: 'Bogotá', articuloSurteId: 'ar-018', motivoBodega: MOTIVO_SO7 })
    };

    // ---------- HISTORIA AMPLIADA DE INVENTARIO (versión 25) ----------
    // 25 pedidos de material de muchas personas, en todos los estados, y los movimientos de bodega que dejan (cada entrega es una salida con su pedido,
    // cada compra recibida es una entrada con su compra). Cada artículo con historia cuadra: la cantidad que tiene hoy es lo que dicen sus movimientos
    // (la cantidad inicial se calcula para que cierre justo). Todos los nombres son de personas.js y quien los registra es Bodega (o la Jefe).
    const quien = nombre => { const p = window.DEMO.PERSONAS.find(x => x.nombre === nombre); return p ? { rol: p.rol, correo: p.correo } : { rol: '', correo: '' }; };
    const ANDRES = 'Andrés Beltrán', CAROLINA = 'Carolina Castillo';
    const filasMov = {};   // artículo -> filas por registrar (en cualquier orden; se ordenan por fecha)
    const fila = (artId, d, h, m, tipo, motivo, cant, persona, proyecto, nota, extra) => { (filasMov[artId] = filasMov[artId] || []).push({ d, h, m, tipo, motivo, cant, persona, proyecto, nota, extra: extra || {} }); };
    // Pedidos: [id, artículo, quién pide, cuánto pidió, para qué, proyecto, estado, día del pedido, día de la respuesta, cuánto se entregó, quién respondió, motivo o nota, extra]
    const PEDIDOS = [
      ['so-008', 'ar-002', 'Elkin Bruno', 3, 'Botas para el personal de logística', 'Proyecto Costa Norte', 'entregada', 113, 112, 3, ANDRES],
      ['so-009', 'ar-002', 'Milena Bermúdez', 6, 'Botas para las visitas de campo de la ruta alta', 'Proyecto Ruta Alta', 'entregada', 69, 68, 6, ANDRES],
      ['so-010', 'ar-002', 'Julio Flórez', 3, 'Botas para el trabajo de noche', 'Proyecto Costa Norte', 'entregada', 10, 9, 3, CAROLINA],
      ['so-011', 'ar-007', 'Luis Humberto López', 2, 'Extensiones para el taller con la comunidad', 'Proyecto Ruta Alta', 'entregada', 96, 95, 2, ANDRES],
      ['so-012', 'ar-008', 'Natalia Herrera', 3, 'Multitomas para la sala de reuniones', 'Oficina', 'entregada', 53, 52, 3, ANDRES],
      ['so-013', 'ar-009', 'Yuliana Murcia', 6, 'Cinta para organizar los cables de la oficina', 'Oficina', 'entregada', 41, 40, 6, ANDRES],
      ['so-014', 'ar-010', 'Camila Santana', 2, 'Cables HDMI para las presentaciones', 'Oficina', 'entregada', 61, 60, 2, ANDRES],
      ['so-015', 'ar-010', 'Edisson Suesca', 2, 'Cable para el proyector de la sala', 'Oficina', 'entregada', 31, 30, 2, ANDRES],
      ['so-016', 'ar-011', 'Nicolle Quintero', 4, 'Mouse para los portátiles nuevos', 'Oficina', 'entregada', 76, 75, 4, ANDRES],
      ['so-017', 'ar-011', 'Viviana Ardila', 3, 'Mouse para el equipo de contratos', 'Oficina', 'entregada', 35, 34, 3, ANDRES],
      ['so-018', 'ar-012', 'Paola Martínez', 2, 'Tóner para la impresora de seguimiento', 'Oficina', 'entregada', 89, 88, 2, ANDRES],
      ['so-019', 'ar-012', 'Solanyi Surquira', 2, 'Tóner para la impresora de la oficina', 'Oficina', 'entregada', 42, 41, 2, ANDRES],
      ['so-020', 'ar-015', 'Giovanna Bohórquez', 4, 'Papel higiénico para las sedes', 'Oficina', 'entregada', 56, 55, 4, ANDRES],
      ['so-021', 'ar-016', 'Alejandra Nivia', 3, 'Café para la reunión de gestión humana', 'Oficina', 'entregada', 59, 58, 3, ANDRES],
      ['so-022', 'ar-016', 'Melissa Arias', 5, 'Café para la oficina de gestión humana', 'Oficina', 'entregada', 7, 6, 3, ANDRES, 'Se entregaron 3 de 5'],
      ['so-023', 'ar-016', 'Heidy Lorena Castillo', 4, 'Café para el área contable', 'Oficina', 'rechazada', 5, 4, 0, ANDRES, 'No había café en la bodega: se avisó a Compras'],
      ['so-024', 'ar-017', 'Marcela Tamayo', 4, 'Vasos para el día de integración', 'Oficina', 'entregada', 28, 27, 4, ANDRES],
      ['so-025', 'ar-019', 'Oscar Farfán', 4, 'Botas para el conductor y el mecánico', 'Proyecto Costa Norte', 'entregada', 63, 62, 4, ANDRES, '', { bodega: 'Riohacha', bodegaSurte: 'Bogotá', articuloSurteId: 'ar-019', motivoBodega: 'En Riohacha no había' }],
      ['so-026', 'ar-019', 'Santiago Valencia', 4, 'Botas para la visita a la obra', 'Proyecto Ruta Alta', 'entregada', 22, 21, 4, ANDRES],
      ['so-027', 'ar-006', 'Nury Acosta', 3, 'Tapabocas para la visita a la sede', 'Oficina', 'entregada', 45, 44, 3, ANDRES],
      ['so-028', 'ar-012', 'Edisson Suesca', 2, 'Tóner para su impresora', 'Oficina', 'rechazada', 5, 4, 0, ANDRES, 'No había tóner: se avisó a Compras'],
      ['so-029', 'ar-003', 'Alejandra Nivia', 20, 'Chalecos para una jornada de campo', 'Proyecto Costa Norte', 'rechazada', 18, 17, 0, ANDRES, 'Es mucho para una sola jornada: pide máximo 5'],
      ['so-030', 'ar-005', 'Leidy Ramos', 12, 'Cascos para una visita a la obra', 'Proyecto Ruta Alta', 'rechazada', 26, 25, 0, ANDRES, 'Cuenta primero para cuántas personas son: máximo 3 por persona'],
      ['so-031', 'ar-014', 'Harold Beltrán', 1, 'Jabón líquido para el baño del segundo piso', 'Oficina', 'pendiente', 1, 0, 0, ''],
      ['so-032', 'ar-006', 'Camila Santana', 1, 'Tapabocas para la visita a una comunidad', 'Proyecto Costa Norte', 'pendiente', 1, 0, 0, ''],
      ['so-033', 'ar-006', 'Daniela Gómez', 2, 'Tapabocas para la jornada de campo en Riohacha', 'Proyecto Costa Norte', 'entregada', 15, 14, 2, ANDRES],
      ['so-034', 'ar-015', 'Jhon Ruiz', 2, 'Papel higiénico para la sede de Guamal', 'Oficina', 'entregada', 12, 11, 2, ANDRES],
      // Pedidos recientes en los últimos 14 días repartidos en las 3 bodegas (versión 29).
      ['so-035', 'ar-006', 'Elkin Bruno', 2, 'Tapabocas para visitas en Riohacha', 'Proyecto Costa Norte', 'entregada', 5, 4, 2, 'Daniela Gómez'],
      ['so-036', 'ar-007', 'Milena Bermúdez', 1, 'Extensión para jornada en comunidad', 'Proyecto Ruta Alta', 'entregada', 4, 3, 1, 'Daniela Gómez'],
      ['so-037', 'ar-015', 'Julio Flórez', 2, 'Papel higiénico para la sede de Guamal', 'Oficina', 'entregada', 3, 2, 2, 'Jhon Ruiz'],
      ['so-038', 'ar-017', 'Paola Martínez', 3, 'Vasos desechables para reuniones de seguimiento', 'Oficina', 'entregada', 2, 1, 3, ANDRES],
      ['so-039', 'ar-019', 'Natalia Herrera', 2, 'Botas de seguridad para visita de campo', 'Proyecto Ruta Alta', 'entregada', 3, 2, 2, ANDRES],
      ['so-040', 'ar-009', 'Camila Santana', 4, 'Cinta aislante para equipo de sonido', 'Oficina', 'entregada', 11, 10, 4, 'Daniela Gómez'],
      ['so-041', 'ar-015', 'Viviana Ardila', 2, 'Papel higiénico para brigada en Guamal', 'Proyecto Ruta Alta', 'entregada', 10, 9, 2, 'Jhon Ruiz'],
      ['so-042', 'ar-017', 'Solanyi Surquira', 2, 'Vasos desechables para sala de juntas', 'Oficina', 'entregada', 12, 11, 2, ANDRES],
      ['so-043', 'ar-011', 'Edisson Suesca', 3, 'Mouse inalámbrico para puesto temporal', 'Oficina', 'rechazada', 2, 1, 0, 'Daniela Gómez', 'Se revisa inventario de equipos primero']
    ];
    PEDIDOS.forEach(([id, art, pide, cant, para, proy, est, dPed, dResp, entregada, por, nota, extra]) => {
      const q = quien(pide), a = articulos[art], ex = extra || {};
      const datos = { entregadaPor: '', fechaEntrega: '', motivo: '' };
      if (est !== 'pendiente') Object.assign(datos, { entregadaPor: por, fechaEntrega: iso(-dResp, 10, 20), motivo: nota || '' });
      if (est === 'entregada') Object.assign(datos, { bodegaSurte: ex.bodegaSurte || a.bodega, articuloSurteId: art }, ex.motivoBodega ? { motivoBodega: ex.motivoBodega } : {}, ex.bodega ? { bodega: ex.bodega } : {});
      solicitudes[id] = solicitud(art, cant, pide, q.rol, para, proy, est, iso(-dPed, 9 + (dPed % 6), 15), datos);
      if (est === 'entregada') fila(art, dResp, 10, 20, 'salida', 'entrega', entregada, pide, proy, nota || '', Object.assign({ solicitudId: id, por, porRol: por === CAROLINA ? 'jefe' : 'asistente' },
        ex.bodegaSurte && ex.bodegaSurte !== ex.bodega ? { bodegaPedida: ex.bodega, motivoBodega: ex.motivoBodega } : {}));
    });
    // Compras recibidas en bodega: entran por su compra, al precio que se pagó por unidad.
    Object.values({ a: ['co-015', 'ar-002'], b: ['co-016', 'ar-011'], c: ['co-017', 'ar-019'], d: ['co-021', 'ar-015'], e: ['co-023', 'ar-006'], f: ['co-024', 'ar-015'], g: ['co-025', 'ar-017'] }).forEach(([cid, art]) => {
      const c = compras[cid], u = Math.round(c.valorReal / c.cantidad);
      fila(art, -desfase(c.fechaCompra), 16, 0, 'entrada', 'compra', c.cantidad, c.proveedor, '', `Llegó la compra: ${c.que}`,
        { compraId: cid, costoUnit: u, valor: c.valorReal, por: c.recibioPor || ANDRES, porRol: c.recibioPor === CAROLINA ? 'jefe' : 'asistente' });
    });
    // Un daño, un traslado reciente y conteos con diferencia (los registra Bodega y la Jefe).
    fila('ar-015', 33, 11, 30, 'salida', 'dano', 2, '', '', 'Se mojaron 2 paquetes por una gotera en la bodega');
    fila('ar-009', 30, 16, 20, 'ajuste', 'conteo', -2, '', '', 'Conteo físico: faltaban 2 rollos', { por: CAROLINA, porRol: 'jefe' });
    fila('ar-008', 9, 15, 40, 'ajuste', 'conteo', -1, '', '', 'Conteo físico semanal: faltaba una multitoma en estante B1', { por: 'Daniela Gómez', porRol: 'asistente' });
    fila('ar-006', 4, 14, 0, 'salida', 'traslado', 1, '', '', 'Traslado a Guamal: reposición semanal de tapabocas', { trasladoId: 'tr-demo2', bodegaOtra: 'Guamal', por: 'Daniela Gómez', porRol: 'asistente' });
    // Entrada y entrega reciente en Guamal (ar-020 queda con saldo 2, igual que su cantidad actual).
    movimientos['mo-tr2-in'] = mov('ar-020', 'entrada', 'traslado', 1, 3, '', '', iso(-4, 14, 0), 'Traslado desde Riohacha: reposición semanal de tapabocas',
      { trasladoId: 'tr-demo2', bodega: 'Guamal', bodegaOtra: 'Riohacha', por: 'Jhon Ruiz', porRol: 'asistente' });
    movimientos['mo-tr2-out'] = mov('ar-020', 'salida', 'entrega', 1, 2, 'Julio Flórez', 'Proyecto Costa Norte', iso(-2, 11, 15), 'Tapabocas para reunión en Guamal',
      { bodega: 'Guamal', por: 'Jhon Ruiz', porRol: 'asistente' });
    // Los artículos que ya traían movimientos (tapabocas de Riohacha y linternas de Bogotá) solo reciben lo que les falta antes de lo que ya tenían.
    const YA_TENIAN = { 'ar-006': -2, 'ar-018': -1 };   // lo que ya sumaban sus movimientos de antes
    filasMov['ar-018'] = filasMov['ar-018'] || [];   // solo le falta su cantidad inicial (ya tenía la salida de la linterna)
    let nMov = 16;
    Object.entries(filasMov).forEach(([art, filas]) => {
      const a = articulos[art], delta = x => (x.tipo === 'salida' ? -x.cant : x.cant);
      filas.sort((x, y) => (y.d - x.d) || (x.h - y.h) || (x.m - y.m));
      let saldo = a.cantidad - filas.reduce((t, x) => t + delta(x), 0) - (YA_TENIAN[art] || 0);
      const nuevo = (d, h, m, tipo, motivo, cant, persona, proyecto, nota, extra) => { movimientos['mo-' + String(++nMov).padStart(3, '0')] = mov(art, tipo, motivo, cant, saldo, persona, proyecto, iso(-d, h, m), nota, extra); };
      nuevo(170, 8, 30, 'entrada', 'inicial', saldo, '', '', 'Existencias al empezar el inventario', {});
      filas.forEach(x => { saldo += delta(x); nuevo(x.d, x.h, x.m, x.tipo, x.motivo, x.cant, x.persona, x.proyecto, x.nota, x.extra); });
    });

    campo.forEach(([id]) => {
      const art = 'ar-kit-' + id, cantidad = articulos[art].cantidad;
      movimientos['mo-kit-' + id] = mov(art, 'entrada', 'inicial', cantidad, cantidad, '', '', iso(-15, 8, 30), 'Existencias para los kits');
    });

    // ---------- VEHÍCULOS ----------
    // Cada carro tiene su hoja de vida aquí; las novedades y las entregas (salida y llegada) van aparte, con sus fotos.
    // Plan de mantenimiento de ejemplo: { id, tarea, cadaKm, cadaDias, ultimoKm, ultimaFecha (días atrás), ultimoCosto }.
    // «hechos» guarda cada vez que se hizo con su costo (así se suma lo gastado en un periodo).
    const mtto = (id, tarea, cadaKm, cadaDias, ultimoKm, haceDias, ultimoCosto) => ({ id, tarea, cadaKm, cadaDias, ultimoKm, ultimaFecha: dias(haceDias), ultimoCosto,
      hechos: ultimoCosto ? [{ fecha: dias(haceDias), km: ultimoKm, costo: ultimoCosto }] : [] });
    // Líneas del historial de cada carro, con el mismo texto que escribe la app al hacer cada cosa.
    const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
    const fCorta = f => { const [y, m, d] = f.split('-').map(Number); return d + ' ' + MES_CORTO[m - 1] + (y !== base.getFullYear() ? ' ' + y : ''); };
    const kmTxt = n => n.toLocaleString('es-CO') + ' km';
    const copTxt = n => '$ ' + n.toLocaleString('es-CO');
    const hMtto = (tarea, km, haceDias, costo, por) => ({ fecha: iso(-haceDias, 11, 0), texto: `Mantenimiento hecho: ${tarea} (${kmTxt(km)}, ${fCorta(dias(-haceDias))}, costó ${copTxt(costo)})`, por });
    const hDocs = (haceDias, soat, tecno, por) => ({ fecha: iso(-haceDias, 9, 30), texto: `Actualizó los documentos (SOAT ${fCorta(soat)}, técnico-mecánica ${fCorta(tecno)})`, por });
    const hAsigna = (haceDias, cond, por) => ({ fecha: iso(-haceDias, 8, 15), texto: `Asignado a ${cond}`, por });
    // Cada carro tiene UN conductor asignado (nombre y correo de prueba de personas.js) y su sede (Bogotá, Riohacha o Guamal).
    const CORREO_OSCAR = window.DEMO.correoPrueba('conductor', 'Oscar Farfán');
    const CORREO_CAMILO = window.DEMO.correoPrueba('conductor', 'Camilo Rojas', 'Bogotá');
    const CORREO_HERNAN = window.DEMO.correoPrueba('conductor', 'Hernán Brito', 'Riohacha');
    const CORREO_RAFAEL = window.DEMO.correoPrueba('conductor', 'Rafael Ospino', 'Riohacha');
    const CORREO_YESID = window.DEMO.correoPrueba('conductor', 'Yesid Pabón', 'Guamal');
    const CORREO_LUIS = window.DEMO.correoPrueba('conductor', 'Luis Mendoza', 'Guamal');
    const vehiculos = {
      've-abc123': { placa: 'ABC 123', marca: 'Toyota', modelo: 'Hilux', anio: 2022, color: 'Blanco', sede: 'Bogotá', conductor: 'Oscar Farfán', conductorCorreo: CORREO_OSCAR, km: 45210,
        soat: dias(12), tecno: dias(200), estado: 'disponible', historial: [
          hMtto('Alineación y balanceo', 38000, 200, 120000, 'Wilson Muñoz'), hMtto('Cambio de aceite', 40300, 70, 190000, 'Wilson Muñoz'), hAsigna(172, 'Oscar Farfán', 'Wilson Muñoz'),
          { fecha: iso(-1, 6, 40), texto: 'Salió con Oscar Farfán (45.180 km)', por: 'Oscar Farfán' }, { fecha: iso(-1, 17, 30), texto: 'Llegó con Oscar Farfán (45.210 km)', por: 'Oscar Farfán' }],
        mttos: [mtto('mt-aceite', 'Cambio de aceite', 5000, 180, 40300, -70, 190000), mtto('mt-alin', 'Alineación y balanceo', 10000, 365, 38000, -200, 120000)] },
      've-mno345': { placa: 'MNO 345', marca: 'Nissan', modelo: 'Frontier', anio: 2023, color: 'Azul', sede: 'Bogotá', conductor: 'Camilo Rojas', conductorCorreo: CORREO_CAMILO, km: 18420,
        soat: dias(180), tecno: dias(240), estado: 'disponible', historial: [
          hAsigna(90, 'Camilo Rojas', 'Wilson Muñoz'), hMtto('Cambio de aceite', 15200, 50, 195000, 'Wilson Muñoz')],
        mttos: [mtto('mt-aceite', 'Cambio de aceite', 5000, 180, 15200, -50, 195000)] },
      've-def456': { placa: 'DEF 456', marca: 'Chevrolet', modelo: 'D-Max', anio: 2021, color: 'Gris', sede: 'Riohacha', conductor: 'Hernán Brito', conductorCorreo: CORREO_HERNAN, km: 62800,
        soat: dias(150), tecno: dias(-5), estado: 'disponible', historial: [hMtto('Cambio de aceite', 57500, 150, 185000, 'Wilson Muñoz'), hAsigna(172, 'Hernán Brito', 'Wilson Muñoz')],
        mttos: [mtto('mt-aceite', 'Cambio de aceite', 5000, 180, 57500, -150, 185000)] },
      've-jkl012': { placa: 'JKL 012', marca: 'Toyota', modelo: 'Fortuner', anio: 2023, color: 'Plata', sede: 'Riohacha', conductor: 'Rafael Ospino', conductorCorreo: CORREO_RAFAEL, km: 21340,
        soat: dias(240), tecno: dias(300), estado: 'disponible',
        historial: [hDocs(125, dias(240), dias(300), 'Wilson Muñoz'), hMtto('Revisión de los 10.000 km', 20900, 20, 150000, 'Wilson Muñoz'), hAsigna(45, 'Rafael Ospino', 'Wilson Muñoz')],
        mttos: [mtto('mt-revision', 'Revisión de los 10.000 km', 10000, 180, 20900, -20, 150000)] },
      've-pqr678': { placa: 'PQR 678', marca: 'Ford', modelo: 'Ranger', anio: 2020, color: 'Blanco', sede: 'Riohacha', conductor: '', conductorCorreo: '', km: 74600,
        soat: dias(110), tecno: dias(140), estado: 'en-taller', historial: [
          hMtto('Cambio de aceite', 72100, 45, 210000, 'Ana Fuentes'), { fecha: iso(-5, 9, 0), texto: 'Entró al taller por mantenimiento', por: 'Ana Fuentes' }],
        mttos: [mtto('mt-aceite', 'Cambio de aceite', 5000, 180, 72100, -45, 210000)] },
      've-ghi789': { placa: 'GHI 789', marca: 'Mitsubishi', modelo: 'L200', anio: 2020, color: 'Rojo', sede: 'Guamal', conductor: 'Yesid Pabón', conductorCorreo: CORREO_YESID, km: 88450,
        soat: dias(90), tecno: dias(120), estado: 'disponible', historial: [
          hMtto('Pastillas de freno', 88200, 8, 260000, 'Wilson Muñoz'), { fecha: iso(-8, 9, 0), texto: 'Entró al taller por mantenimiento', por: 'Wilson Muñoz' },
          { fecha: iso(-2, 10, 0), texto: 'Salió del taller: quedó disponible', por: 'Edwin Castaño' }, hAsigna(2, 'Yesid Pabón', 'Edwin Castaño')],
        mttos: [mtto('mt-pastillas', 'Pastillas de freno', 30000, 540, 88200, -8, 260000)] },
      've-stu901': { placa: 'STU 901', marca: 'Toyota', modelo: 'Hilux', anio: 2022, color: 'Plata', sede: 'Guamal', conductor: 'Luis Mendoza', conductorCorreo: CORREO_LUIS, km: 31650,
        soat: dias(160), tecno: dias(210), estado: 'disponible', historial: [
          hAsigna(80, 'Luis Mendoza', 'Edwin Castaño'), hMtto('Cambio de aceite', 29000, 40, 200000, 'Edwin Castaño')],
        mttos: [mtto('mt-aceite', 'Cambio de aceite', 5000, 180, 29000, -40, 200000)] }
    };
    // ---------- RESERVAS DE CARRO (viajes que no son reuniones; todo inventado) ----------
    // Cada reserva lleva la sede de quien la pidió: hay una pedida en Bogotá, una en Riohacha y una en Guamal para probar cada sede.
    const reservas = {
      'rs-001': { fecha: dias(1), hora: '07:30', destino: 'Maicao: llevar los contratos firmados', motivo: 'Hay que entregarlos antes del mediodía', estado: 'pedida',
        por: 'Oscar Farfán', porRol: 'conductor', pideCorreo: correoDe('conductor', 'Oscar Farfán'), en: dias(0), sede: 'Bogotá' },
      'rs-002': { fecha: dias(0), hora: '14:00', destino: 'Riohacha: recoger material en el proveedor', motivo: 'Recoger los chalecos y los cables que ya se pagaron', estado: 'aprobada',
        por: 'Carolina Castillo', porRol: 'jefe', pideCorreo: correoDe('jefe', 'Carolina Castillo'), en: dias(-1), sede: 'Bogotá',
        vehiculoId: 've-abc123', placa: 'ABC 123', conductor: 'Oscar Farfán', conductorCorreo: CORREO_OSCAR, decidePor: 'Wilson Muñoz', decideCorreo: correoDe('carros', 'Wilson Muñoz'), decideEn: dias(-1) },
      'rs-003': { fecha: dias(3), hora: '09:00', destino: 'Uribia: visita al proveedor del agua', motivo: 'Conocer el lugar de donde reparten', estado: 'rechazada',
        por: 'Oscar Farfán', porRol: 'conductor', pideCorreo: correoDe('conductor', 'Oscar Farfán'), en: dias(-2), sede: 'Bogotá',
        motivoRechazo: 'Ese día no hay carro libre con los papeles al día', decidePor: 'Wilson Muñoz', decideCorreo: correoDe('carros', 'Wilson Muñoz'), decideEn: dias(-1) },
      'rs-004': { fecha: dias(2), hora: '08:00', destino: 'Uribia: llevar equipos a la sede', motivo: 'Visita de seguimiento en la zona norte', estado: 'pedida',
        por: 'Hernán Brito', porRol: 'conductor', pideCorreo: CORREO_HERNAN, en: dias(0), sede: 'Riohacha' },
      'rs-005': { fecha: dias(2), hora: '09:00', destino: 'Acacías: recoger suministros', motivo: 'Traslado de materiales para la cuadrilla de campo', estado: 'pedida',
        por: 'Yesid Pabón', porRol: 'conductor', pideCorreo: CORREO_YESID, en: dias(0), sede: 'Guamal' }
    };
    // Foto de ejemplo (pequeña e inventada) para las novedades y entregas de muestra.
    const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wAARCABuAKADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDOiieaZIoxud2CqM4yT0pZYWhIDFDn+46t/ImpNPkSHUbWWQ7USVGY46AEZqza3UYWQIyWUhKkOm88DOR3POR7cVuc5QZGRUZlIDjcp9Rkj+YNLFG80yRRjc7sFUZxknpW1LqMUsSiG6NsRnbkN8i73O3gdwyf984pllfW8d2siTfZYxdGVl2n5o8jC8Dtg/nRcLIxaBycVqT3kLad5SFADGihMPkMMZPXaM4PI55pZbqOWwEEW0lkRFiAcsHGMnrt5weRzzRcLGWRgkenpSVv317Cr3katGDvmVlIcl2LNgjB29COTyMU2HVI1eFTOwjV7YEYOAgTEg+mcZ9fei4WMKnyxvDM8Ug2ujFWGc4I61qmdYtNtVeb5GtpB5GD8xLuAfTg4P4U+7vreR7ho58xP5uYtp/eMxJVumOMr1/u0XCxiUUUUxBRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRWz4Zhin1GRZo0kURE4dQRnI9aT0GlcxqK9C/s6y/wCfO3/79L/hR/Z1l/z52/8A36X/AAqecrkPPaK9C/s6y/587f8A79L/AIUf2dZf8+dv/wB+l/wo5w5Dz2ivQv7Osv8Anzt/+/S/4Uf2dZf8+dv/AN+l/wAKOcOQ89or0L+zrL/nzt/+/S/4Uf2dZf8APnb/APfpf8KOcOQ89orofFVvBB9l8mGOLdvzsUDP3fSueqk7ktWYUUUUxBRRRQAUUUUAFFdT4L/5ff8AgH/s1dTUOVmWoXVzy2tzwn/yE5f+uJ/9CWu2prgkcUnK5ShYiop2xvSjY3pUlDaKdsb0o2N6UANop2xvSjY3pQA2inbG9KNjelAHL+L/APlz/wCB/wDstc1XqEakZzTqpSsS4Xdzy2ivUqwPGH/IKi/67j/0FqalclwsjjKKKKsgKKKKAOp8F/8AL7/wD/2auprlvBf/AC+/8A/9mrqaylubR2CiiipKCiiigAooooAKKKKACiiigAooooAKwPGH/IKi/wCu4/8AQWrfrA8Yf8gqL/ruP/QWpx3JlscZRRRWxiFFFFAHU+C/+X3/AIB/7NXU1y3gv/l9/wCAf+zV1NZS3No7BRUV1cw2dtJcXEixxRjLMe1cZqXjwrK8enWyMqtgSzE4cf7oxjn3/D0ko7iiuH03x4WlSPUbZFVmwZYScIP905zz7/h69na3MN5bR3FvIskUgyrDvQBLRRRQAUUUUAFFI7rHGzyMqIoJZmOAAO5NcbqvjqKKRo9MgWcYGJpMhc9/l4J49xz+oB2dFcFZ+PpxJi9s4nQkcwkqVHfg5z+YrtLC/ttRthcWcyyxEkZGRgjsQeRQBZrA8Yf8gqL/AK7j/wBBat+sDxh/yCov+u4/9BanHcmWxxlFFFbGIUUUUAb/AIY1G1sPtX2qXy9+zb8pOcZz0HvW/wD8JFpf/P1/5Df/AArgaKlxTKUmtDS8ba7HeJBaWU7mEgvNhSobn5Rzzxgn06fhx9X9SjJKyAEgDB9vSqFZSVmbRd0Fdh4J12OzSe0vZ3EIAeHKlgvPzDjnnIPp1/Hj6v6bGQWkIIBGB7+tEVdhJ2R6b/wkWl/8/X/kN/8ACj/hItL/AOfr/wAhv/hXA0VpyIy52d9/wkWl/wDP1/5Df/Cj/hItL/5+v/Ib/wCFcDRRyIOdm94w8QwS6YtrYXDlpmxIVUqNgHIJPqSOnofx4OtPUIy8SuASUPP0rMqJKzNIu6Cul8F6yunX7wXMzrazKTtAyA4xg+vQEce3pxzVW9PjLTeZg7VHX3pJXY27I9R/4SLS/wDn6/8AIb/4VkeJNVsr7T44rabzHEoYjaw4wfUe9cxRWqikYubYUUUVRIUUUUAFFFFACOqupVhkHqKoy6fkkxMACejdvxq/RSaTGm1sUItPwQZWBAPRe/41eRVRQqjAHQUtFCSQNt7hRRRTEFFFFAAQCCCMg9qozaeCSYm2/wCyf8avUUmkxptbGcmnNn944A/2eavxxpEu1FwKdRQkkDk2FFFFMQUUUUAf/9k=';
    const novedades = {
      'no-001': { vehiculoId: 've-abc123', placa: 'ABC 123', tipo: 'rayon', fecha: iso(-2, 17, 50), km: 45150, descripcion: 'Rayón en la puerta derecha, cerca de la manija',
        foto: FOTO, reporta: 'Oscar Farfán', reportaRol: 'conductor', costo: 0, revisada: false, revisadaPor: '', revisadaEn: '', nota: '',
        fotoInfo: { tomadaEn: iso(-2, 17, 50), lat: 11.50412, lon: -72.90377, precision: 12, gps: 'ok', origen: 'camara' }, servidorEn: iso(-2, 17, 50) },
      'no-002': { vehiculoId: 've-ghi789', placa: 'GHI 789', tipo: 'mantenimiento', fecha: iso(-8, 8, 30), km: 88200, descripcion: 'Cambio de aceite, filtros y revisión de frenos',
        foto: FOTO, reporta: 'Wilson Muñoz', reportaRol: 'carros', costo: 380000, revisada: true, revisadaPor: 'Wilson Muñoz', revisadaEn: iso(-8, 9, 0), nota: 'Se llevó al taller del convenio',
        fotoInfo: { tomadaEn: iso(-8, 8, 30), lat: null, lon: null, precision: null, gps: 'no-hay', origen: 'archivo' }, servidorEn: iso(-8, 8, 31) },
      'no-003': { vehiculoId: 've-def456', placa: 'DEF 456', tipo: 'llanta', fecha: iso(-15, 14, 0), km: 62500, descripcion: 'Pinchazo en la llanta trasera izquierda',
        foto: FOTO, reporta: 'Hernán Brito', reportaRol: 'conductor', costo: 45000, revisada: true, revisadaPor: 'Wilson Muñoz', revisadaEn: iso(-15, 16, 0), nota: 'Se despinchó en la vulcanizadora',
        fotoInfo: { tomadaEn: iso(-15, 14, 0), lat: null, lon: null, precision: null, gps: 'sin-senal', origen: 'camara' }, servidorEn: iso(-15, 17, 5) }
    };
    // Cada novedad, tanqueo y salida o llegada lleva el correo del conductor asignado y la sede del carro (copiados de él): así las reglas dejan que cada
    // conductor lea solo lo de su carro y Transporte solo lo de su sede.
    const conCorreo = col => Object.values(col).forEach(x => { x.conductorCorreo = vehiculos[x.vehiculoId].conductorCorreo; x.sede = vehiculos[x.vehiculoId].sede; });
    conCorreo(novedades);
    const fotos5 = { frente: FOTO, atras: FOTO, izquierda: FOTO, derecha: FOTO, llantas: FOTO };
    const revisionOk = { luces: true, llantas: true, documentos: true, herramienta: true };
    const entregas = {
      'en-001': { vehiculoId: 've-def456', placa: 'DEF 456', tipo: 'salida', fecha: iso(-4, 6, 30), km: 62700, combustible: '3/4', conductor: 'Hernán Brito', con: 'Wilson Muñoz',
        fotos: fotos5, revision: revisionOk, observaciones: '', por: 'Hernán Brito', porRol: 'conductor', reunionId: '' },
      'en-002': { vehiculoId: 've-def456', placa: 'DEF 456', tipo: 'llegada', fecha: iso(-4, 18, 10), km: 62800, combustible: '1/4', conductor: 'Hernán Brito', con: 'Wilson Muñoz',
        fotos: fotos5, revision: revisionOk, observaciones: 'Llegó con poco combustible', por: 'Hernán Brito', porRol: 'conductor', reunionId: '' },
      'en-003': { vehiculoId: 've-abc123', placa: 'ABC 123', tipo: 'salida', fecha: iso(-1, 6, 40), km: 45180, combustible: 'lleno', conductor: 'Oscar Farfán', con: 'Wilson Muñoz',
        fotos: fotos5, revision: revisionOk, observaciones: '', por: 'Oscar Farfán', porRol: 'conductor', reunionId: '' },
      // La llegada de ayer: así el ABC 123 está disponible hoy y Oscar puede sacarlo con su reserva (rs-002).
      'en-004': { vehiculoId: 've-abc123', placa: 'ABC 123', tipo: 'llegada', fecha: iso(-1, 17, 30), km: 45210, combustible: '1/2', conductor: 'Oscar Farfán', con: 'Wilson Muñoz',
        fotos: fotos5, revision: revisionOk, observaciones: '', por: 'Oscar Farfán', porRol: 'conductor', reunionId: '' }
    };
    conCorreo(entregas);

    // Tanqueos de ejemplo (valores inventados): [días atrás, hora, km, galones, tanque lleno]. El valor sale del precio del galón de cada carro.
    // El ABC 123 trae un último tanqueo con consumo raro (rindió mucho menos que lo normal) para ver el aviso.
    const tanqueos = {};
    // Cada tanqueo lo anota el conductor del carro (y cada cuarto lo anota Transporte); el GHI 789 no tiene conductor: todos son de Transporte.
    const encCarrosDe = s => (s === 'Riohacha' ? 'Ana Fuentes' : s === 'Guamal' ? 'Edwin Castaño' : 'Wilson Muñoz');
    const tanqueosDe = (veh, placa, precio, lista) => lista.forEach(([haceDias, hora, km, galones, lleno], i) => {
      const v = vehiculos[veh], cond = v.conductor, porCarros = !cond || i % 4 === 3;
      tanqueos['ta-' + veh.slice(3, 6) + '-' + (i + 1)] = { vehiculoId: veh, placa, fecha: iso(-haceDias, hora, 10), km, galones, valor: Math.round(galones * (precio + (i % 3) * 150) / 100) * 100, lleno: lleno !== false,
        foto: FOTO, por: porCarros ? encCarrosDe(v.sede) : cond, porRol: porCarros ? 'carros' : 'conductor', conductorCorreo: v.conductorCorreo, sede: v.sede };
    });
    tanqueosDe('ve-abc123', 'ABC 123', 12900, [[52, 17, 43380, 18.0], [38, 16, 43900, 17.6], [24, 17, 44420, 17.4], [11, 17, 44930, 17.9], [1, 6, 45170, 15.0]]);
    tanqueosDe('ve-mno345', 'MNO 345', 12900, [[42, 16, 17420, 16.0], [22, 17, 17920, 17.2], [5, 16, 18410, 16.9]]);
    tanqueosDe('ve-def456', 'DEF 456', 12950, [[48, 16, 61650, 20.5], [33, 17, 62100, 16.8], [26, 15, 62250, 8.0, false], [19, 17, 62430, 4.4], [4, 6, 62690, 9.8]]);
    tanqueosDe('ve-jkl012', 'JKL 012', 15500, [[44, 15, 20300, 22.5], [29, 16, 20720, 17.4], [15, 17, 21100, 15.5], [3, 16, 21340, 10.0]]);
    tanqueosDe('ve-pqr678', 'PQR 678', 12950, [[35, 16, 73800, 18.0], [10, 17, 74300, 17.8]]);
    tanqueosDe('ve-ghi789', 'GHI 789', 12900, [[40, 16, 87300, 21.2], [24, 17, 87800, 18.0], [9, 16, 88190, 14.2]]);
    tanqueosDe('ve-stu901', 'STU 901', 12900, [[36, 16, 30600, 17.5], [18, 17, 31120, 18.0], [3, 16, 31620, 17.2]]);

    // ---------- HISTORIA AMPLIADA DE LOS CARROS (versión 25) ----------
    // Casi 6 meses de vida de los 4 carros, repartida en meses distintos: tanqueos (casi todos rinden lo normal y hay 3 con consumo raro), 14 salidas con su llegada,
    // 13 novedades (unas revisadas con costo y otras sin revisar), mantenimientos «Hecho» con costo y cambios de conductor. Nada de lo que ya tenía cada carro (km de hoy,
    // estado, papeles) cambia; todo lo nuevo va ANTES, con kilómetros que solo suben en cada carro (lo comprueba pruebas/prueba.mjs).
    // Cambio de conductor: el GHI 789 lo llevó Rafael Ospino hasta hace 46 días; ese día Rafael pasó al JKL 012 y el GHI quedó sin conductor (hoy está en el taller).
    // Cada registro guarda el conductor que tenía el carro EN ESE MOMENTO (por eso Reportes reparte bien los gastos por conductor).
    // Las salidas y llegadas las registra el Conductor de ese carro (una, la Jefe); Transporte (Wilson) solo entrega las llaves, anota tanqueos y revisa novedades.
    // Reuniones ya hechas (y una cancelada) que le dan sentido a los viajes: cada una con su carro, su conductor y su gente. Se arman más abajo, en la sección de reuniones.
    const PASADAS = [
      { id: 're-009', com: 'Comunidad Ejemplo Sabana', n: -118, hora: '09:30', lugar: 'Cancha de Ejemplo Sabana', pers: 22, proy: 'Proyecto Costa Norte', carros: [['ve-ghi789', 'Rafael Ospino']], profes: ['Milena Bermúdez'], logi: 'Julio Flórez',
        actaPor: 'Paola Martínez', asist: 20, inicio: '09:40', fin: '12:00', obs: 'Se explicó el cronograma de obra. La comunidad pidió que se avise antes de cada visita.' },
      { id: 're-008', com: 'Comunidad Ejemplo Páramo', n: -70, hora: '07:30', lugar: 'Salón comunal de Ejemplo Páramo', pers: 35, proy: 'Proyecto Ruta Alta', carros: [['ve-ghi789', 'Rafael Ospino']], profes: ['Margaret Pulido', 'Natalia Herrera'], logi: 'Elkin Bruno',
        actaPor: 'Solanyi Surquira', asist: 31, inicio: '07:45', fin: '11:15', obs: 'Reunión larga: la comunidad pidió una segunda visita para revisar el camino. Se tomaron fotos de la lista.' },
      { id: 're-005', com: 'Comunidad Ejemplo Puerto', n: -45, hora: '08:30', lugar: 'Casa comunal de Ejemplo Puerto', pers: 28, proy: 'Proyecto Costa Norte', carros: [['ve-abc123', 'Oscar Farfán']], profes: ['Margaret Pulido', 'Milena Bermúdez'], logi: 'Elkin Bruno',
        actaPor: 'Paola Martínez', asist: 26, inicio: '08:40', fin: '11:30', obs: 'Se presentó el proyecto y se resolvieron dudas sobre los tiempos de la obra.' },
      { id: 're-006', com: 'Comunidad Ejemplo Valle', n: -40, hora: '09:00', lugar: 'Escuela de Ejemplo Valle', pers: 18, proy: 'Proyecto Ruta Alta', carros: [['ve-def456', 'Hernán Brito']], profes: ['Viviana Ardila', 'Jorge Alberto Pérez'], logi: 'Julio Flórez',
        actaPor: 'Paola Martínez', asist: 17, inicio: '09:10', fin: '11:20', obs: 'Se firmaron los acuerdos de la ruta. Falta que dos líderes entreguen sus documentos.' },
      { id: 're-007', com: 'Comunidad Ejemplo Mesa', n: -36, hora: '10:00', lugar: 'Kiosco de Ejemplo Mesa', pers: 15, proy: 'Proyecto Costa Norte', carros: [['ve-jkl012', 'Rafael Ospino']], profes: ['Luis Humberto López'], logi: 'Elkin Bruno',
        actaPor: 'Solanyi Surquira', asist: 15, inicio: '10:05', fin: '12:00', obs: 'Reunión corta de seguimiento. Todos los asistentes firmaron la lista.' },
      { id: 're-010', com: 'Comunidad Ejemplo Ribera', n: -30, hora: '08:00', lugar: 'Iglesia de Ejemplo Ribera', pers: 40, proy: 'Proyecto Costa Norte', carros: [['ve-abc123', 'Oscar Farfán']], profes: ['Margaret Pulido', 'Viviana Ardila'], noVa: ['Luis Humberto López'], logi: 'Julio Flórez',
        actaPor: 'Paola Martínez', asist: 36, inicio: '08:15', fin: '12:30', obs: 'Reunión de dos días de viaje: se salió el día anterior por la distancia. Llegó más gente de la esperada.' },
      { id: 're-011', com: 'Comunidad Ejemplo Lomas', n: -20, hora: '15:00', lugar: 'Cancha de Ejemplo Lomas', pers: 12, proy: 'Proyecto Ruta Alta', carros: [], profes: [], logi: '', cancelada: 'La comunidad pidió cambiarla por la lluvia y todavía no fija otra fecha' },
      // Reuniones realizadas en la semana actual (versión 29, con foto de lista firmada).
      { id: 're-012', com: 'Comunidad Ejemplo Brisa', n: -4, hora: '09:00', lugar: 'Salón comunal de Ejemplo Brisa', pers: 24, proy: 'Proyecto Costa Norte', carros: [['ve-def456', 'Hernán Brito']], profes: ['Margaret Pulido'], logi: 'Elkin Bruno',
        actaPor: 'Paola Martínez', asist: 22, inicio: '09:10', fin: '11:30', obs: 'Se revisaron los avances del proyecto y se firmó la lista de asistencia.', conFoto: true },
      { id: 're-013', com: 'Comunidad Ejemplo Palma', n: -2, hora: '08:30', lugar: 'Escuela de Ejemplo Palma', pers: 19, proy: 'Proyecto Ruta Alta', carros: [['ve-stu901', 'Luis Mendoza']], profes: ['Milena Bermúdez'], logi: 'Julio Flórez',
        actaPor: 'Solanyi Surquira', asist: 18, inicio: '08:40', fin: '11:00', obs: 'Se concertó el cronograma de visitas de campo.', conFoto: true }
    ];
    const CORREO_DE = { 'Oscar Farfán': CORREO_OSCAR, 'Camilo Rojas': CORREO_CAMILO, 'Rafael Ospino': CORREO_RAFAEL, 'Hernán Brito': CORREO_HERNAN, 'Yesid Pabón': CORREO_YESID, 'Luis Mendoza': CORREO_LUIS };
    const COND = { oscar: ['Oscar Farfán', CORREO_OSCAR], camilo: ['Camilo Rojas', CORREO_CAMILO], rafael: ['Rafael Ospino', CORREO_RAFAEL], hernan: ['Hernán Brito', CORREO_HERNAN], yesid: ['Yesid Pabón', CORREO_YESID], luis: ['Luis Mendoza', CORREO_LUIS], nadie: ['', ''] };
    const REV_COMPLETA = { frenos: true, llantas: true, luces: true, direccion: true, aceite: true, agua: true, liquidoFrenos: true, cinturones: true, pito: true, espejos: true, limpiabrisas: true, extintor: true, botiquin: true, kit: true, repuesto: true };
    const revCon = mal => Object.assign({}, REV_COMPLETA, ...mal.map(k => ({ [k]: false })));
    let nEnt = 0;
    /** Una salida con su llegada: [días atrás, hora, minuto, km, combustible]. Deja las dos entregas y sus dos líneas en la hoja de vida, como lo hace la app. */
    function viaje(veh, quienCond, s, l, o) {
      const v = vehiculos[veh], c = COND[quienCond], op = o || {}, reu = op.reunion ? (PASADAS.find(p => p.id === op.reunion) || { com: op.com }) : null;
      const por = op.por || [c[0], 'conductor'];
      [['salida', s, op.salida || [], 'Salió con'], ['llegada', l, op.llegada || [], 'Llegó con']].forEach(([tipo, f, mal, verbo], k) => {
        const fecha = iso(-f[0], f[1], f[2]);
        entregas['en-h' + String(++nEnt).padStart(2, '0')] = { vehiculoId: veh, placa: v.placa, tipo, fecha, km: f[3], combustible: f[4], conductor: c[0], con: op.con || 'Wilson Muñoz',
          fotos: fotos5, revision: revCon(mal), observaciones: (op.obs || [])[k] || '', por: por[0], porRol: por[1], reunionId: op.reunion || '', conductorCorreo: c[1], sede: v.sede };
        v.historial.push({ fecha, texto: `${verbo} ${c[0]} (${kmTxt(f[3])})${reu ? ' · viaje a la ' + reu.com : ''}`, por: por[0] });
      });
    }
    // Las salidas: el conductor que tenía el carro ese día. Con «mal» se anota un punto de la revisión que estaba mal (y se cuenta en observaciones).
    viaje('ve-abc123', 'oscar', [168, 6, 30, 38210, 'lleno'], [168, 17, 40, 38330, '1/2']);
    viaje('ve-abc123', 'oscar', [132, 6, 40, 39200, 'lleno'], [131, 18, 0, 39690, '1/4'], { obs: ['', 'Viaje de dos días a Maicao y Uribia'] });
    viaje('ve-abc123', 'oscar', [68, 6, 30, 40320, 'lleno'], [63, 18, 20, 41420, '1/2'], { obs: ['Brigada de varios días en la alta Guajira', ''] });
    viaje('ve-abc123', 'oscar', [60, 6, 30, 41850, 'lleno'], [57, 17, 50, 42720, '1/4'], { obs: ['El limpiabrisas derecho no barre bien; se avisó a Transporte', 'Llegó con poco combustible'], salida: ['limpiabrisas'] });
    viaje('ve-abc123', 'oscar', [45, 6, 40, 43500, 'lleno'], [45, 17, 20, 43600, '1/2'], { reunion: 're-005' });
    // El viaje de la reunión de la Comunidad Ejemplo Centro (de hace 10 días), que ya estaba en los datos pero sin su salida y su llegada.
    viaje('ve-abc123', 'oscar', [10, 6, 40, 44950, 'lleno'], [10, 17, 30, 45010, '1/2'], { reunion: 're-003', com: 'Comunidad Ejemplo Centro' });
    viaje('ve-abc123', 'oscar', [30, 7, 0, 44100, 'lleno'], [29, 16, 45, 44250, '3/4'], { reunion: 're-010' });
    viaje('ve-def456', 'hernan', [125, 6, 30, 58600, 'lleno'], [124, 17, 40, 58980, '1/2']);
    viaje('ve-def456', 'hernan', [99, 6, 30, 59600, 'lleno'], [99, 17, 30, 59800, '1/4'], { obs: ['El pito no suena; ya se pidió el arreglo', ''], salida: ['pito'] });
    viaje('ve-def456', 'hernan', [40, 6, 40, 61900, 'lleno'], [40, 17, 50, 62010, '1/2'], { reunion: 're-006' });
    viaje('ve-jkl012', 'rafael', [36, 6, 30, 20400, 'lleno'], [36, 18, 10, 20560, '1/2'], { reunion: 're-007' });
    viaje('ve-jkl012', 'rafael', [9, 6, 50, 21150, 'lleno'], [9, 17, 30, 21290, '3/4'], { por: ['Carolina Castillo', 'jefe'], obs: ['La Jefe registró la salida porque Rafael no tenía señal en el teléfono', ''] });
    viaje('ve-ghi789', 'rafael', [160, 6, 45, 83320, 'lleno'], [159, 17, 30, 83650, '1/2'], { obs: ['Viaje a Maicao', ''] });
    viaje('ve-ghi789', 'rafael', [118, 7, 0, 84850, 'lleno'], [118, 18, 0, 85010, '1/4'], { reunion: 're-009' });
    viaje('ve-ghi789', 'rafael', [70, 6, 30, 86200, 'lleno'], [69, 17, 40, 86420, '1/2'], { reunion: 're-008' });
    viaje('ve-ghi789', 'yesid', [1, 7, 0, 88420, 'lleno'], [1, 16, 30, 88450, '3/4'], { con: 'Edwin Castaño' });
    viaje('ve-mno345', 'camilo', [14, 7, 0, 17960, 'lleno'], [14, 17, 15, 18210, '1/2']);
    viaje('ve-stu901', 'luis', [8, 6, 45, 31180, 'lleno'], [8, 17, 10, 31440, '1/2'], { con: 'Edwin Castaño' });
    // Salidas y llegadas recientes en las 3 sedes (últimos 14 días, versión 29; kilómetros siempre crecientes en cada carro).
    viaje('ve-abc123', 'oscar', [13, 7, 0, 44740, 'lleno'], [13, 16, 30, 44840, '3/4']);
    viaje('ve-abc123', 'oscar', [8, 7, 15, 45015, 'lleno'], [8, 16, 45, 45045, '3/4']);
    viaje('ve-abc123', 'oscar', [5, 7, 0, 45055, 'lleno'], [5, 17, 0, 45095, '3/4']);
    viaje('ve-abc123', 'oscar', [4, 7, 15, 45100, '3/4'], [4, 16, 40, 45130, '1/2']);
    viaje('ve-abc123', 'oscar', [3, 7, 30, 45132, '1/2'], [3, 16, 20, 45148, '1/2']);
    viaje('ve-mno345', 'camilo', [11, 7, 10, 18235, 'lleno'], [11, 16, 50, 18290, '3/4']);
    viaje('ve-mno345', 'camilo', [9, 7, 20, 18295, '3/4'], [9, 17, 0, 18340, '1/2']);
    viaje('ve-mno345', 'camilo', [6, 7, 0, 18345, 'lleno'], [6, 17, 15, 18405, '1/2']);
    viaje('ve-mno345', 'camilo', [3, 7, 30, 18410, 'lleno'], [3, 16, 15, 18420, '3/4']);
    viaje('ve-def456', 'hernan', [13, 6, 45, 62505, 'lleno'], [13, 17, 20, 62555, '3/4'], { con: 'Ana Fuentes' });
    viaje('ve-def456', 'hernan', [10, 7, 0, 62560, '3/4'], [10, 16, 45, 62598, '1/2'], { con: 'Ana Fuentes' });
    viaje('ve-def456', 'hernan', [6, 6, 50, 62605, 'lleno'], [6, 17, 30, 62655, '3/4'], { con: 'Ana Fuentes' });
    viaje('ve-def456', 'hernan', [5, 7, 10, 62658, '3/4'], [5, 16, 50, 62688, '1/2'], { con: 'Ana Fuentes' });
    viaje('ve-jkl012', 'rafael', [12, 7, 0, 21105, 'lleno'], [12, 16, 40, 21145, '3/4'], { con: 'Ana Fuentes' });
    viaje('ve-jkl012', 'rafael', [5, 7, 15, 21292, 'lleno'], [5, 16, 55, 21320, '3/4'], { con: 'Ana Fuentes' });
    viaje('ve-jkl012', 'rafael', [4, 7, 30, 21322, '3/4'], [4, 16, 10, 21338, '1/2'], { con: 'Ana Fuentes' });
    viaje('ve-ghi789', 'yesid', [2, 13, 0, 88410, '3/4'], [2, 17, 30, 88419, '3/4'], { con: 'Edwin Castaño' });
    viaje('ve-stu901', 'luis', [12, 6, 50, 31125, 'lleno'], [12, 16, 30, 31175, '3/4'], { con: 'Edwin Castaño' });
    viaje('ve-stu901', 'luis', [6, 6, 45, 31455, 'lleno'], [6, 17, 20, 31520, '3/4'], { con: 'Edwin Castaño' });
    viaje('ve-stu901', 'luis', [5, 7, 0, 31525, '3/4'], [5, 16, 50, 31575, '1/2'], { con: 'Edwin Castaño' });
    viaje('ve-stu901', 'luis', [4, 7, 15, 31580, 'lleno'], [4, 16, 40, 31618, '3/4'], { con: 'Edwin Castaño' });
    viaje('ve-stu901', 'luis', [2, 7, 0, 31622, 'lleno'], [2, 16, 45, 31648, '3/4'], { con: 'Edwin Castaño', reunion: 're-013' });

    // Tanqueos: [días atrás, hora, km, galones, tanque lleno]. Cada uno lo anota el conductor que tenía el carro ese día (y cada cuarto Transporte);
    // si el carro no tenía conductor, todos son de Transporte. El valor sale del precio del galón de cada carro (un poco más barato mientras más viejo).
    const tanqueosHist = (veh, placa, precio, quienEn, lista, pref = 'h') => lista.forEach(([haceDias, hora, km, galones, lleno], i) => {
      const c = COND[quienEn(haceDias)], porCarros = !c[0] || i % 4 === 3;
      tanqueos['ta-' + veh.slice(3, 6) + '-' + pref + (i + 1)] = { vehiculoId: veh, placa, fecha: iso(-haceDias, hora, 10), km, galones,
        valor: Math.round(galones * (precio - Math.floor(haceDias / 45) * 120 + (i % 3) * 150) / 100) * 100, lleno: lleno !== false,
        foto: FOTO, por: porCarros ? 'Wilson Muñoz' : c[0], porRol: porCarros ? 'carros' : 'conductor', conductorCorreo: c[1], sede: vehiculos[veh].sede };
    });
    tanqueosHist('ve-abc123', 'ABC 123', 12900, () => 'oscar', [[165, 17, 38650, 11.0], [140, 16, 39170, 17.9], [124, 17, 39700, 18.3], [108, 16, 40220, 17.9], [66, 16, 40760, 18.6],
      [64, 17, 41290, 18.3], [61, 16, 41830, 18.6], [58, 17, 42390, 19.3], [55, 16, 42930, 18.6]]);
    // El DEF 456 trae un consumo raro (280 km con 18,5 galones) y un tanqueo parcial después de su última llegada.
    tanqueosHist('ve-def456', 'DEF 456', 12950, () => 'hernan', [[140, 16, 58000, 18.0], [128, 17, 58520, 19.2], [116, 16, 59040, 19.0], [105, 17, 59550, 18.9], [94, 16, 59830, 18.5],
      [82, 17, 60350, 19.4], [70, 16, 60800, 16.8], [60, 17, 61100, 11.2], [2, 16, 62800, 5.0, false]]);
    // El JKL 012 estuvo sin conductor hasta hace 45 días (los tanqueos son de Transporte); desde entonces lo lleva Rafael.
    tanqueosHist('ve-jkl012', 'JKL 012', 15500, d => (d > 45 ? 'nadie' : 'rafael'), [[112, 15, 17700, 20.0], [98, 16, 18230, 22.1], [84, 15, 18740, 21.2], [71, 16, 19250, 21.3], [58, 15, 19760, 21.3]]);
    // El GHI 789 lo llevó Rafael hasta hace 46 días; trae un consumo raro (300 km con 20 galones).
    tanqueosHist('ve-ghi789', 'GHI 789', 12900, d => (d > 46 ? 'rafael' : 'nadie'), [[165, 16, 83300, 19.0], [150, 17, 83790, 19.6], [136, 16, 84300, 20.4], [122, 17, 84800, 20.0], [108, 16, 85280, 19.2],
      [93, 17, 85580, 20.0], [79, 16, 86080, 20.0], [64, 17, 86500, 16.8], [52, 16, 86770, 10.8]]);
    // Tanqueos parciales recientes en las 3 sedes (versión 29, no alteran los rendimientos normales de los carros).
    tanqueosHist('ve-mno345', 'MNO 345', 12900, () => 'camilo', [[2, 17, 18420, 6.0, false]], 'r');
    tanqueosHist('ve-ghi789', 'GHI 789', 12900, () => 'yesid', [[1, 17, 88450, 6.5, false]], 'r');
    tanqueosHist('ve-stu901', 'STU 901', 12900, () => 'luis', [[1, 17, 31650, 5.5, false]], 'r');

    // Novedades: [id, carro, conductor de ese día, días atrás, hora, tipo, km, descripción, quién reporta, costo, revisó (vacío = sin revisar), nota]. El conductor las reporta sin costo y quien revisa
    // (Transporte o la Jefe, nunca quien reportó) escribe el costo; las que no tienen quien las revise están «sin revisar».
    const nov = (id, veh, cond, d, h, tipo, km, descripcion, reporta, costo, reviso, nota) => {
      const [nombre, rol] = reporta === 'conductor' ? [COND[cond][0], 'conductor'] : reporta.split('|');
      novedades[id] = { vehiculoId: veh, placa: vehiculos[veh].placa, tipo, fecha: iso(-d, h, 30), km, descripcion, foto: FOTO, reporta: nombre, reportaRol: rol, costo,
        revisada: !!reviso, revisadaPor: reviso || '', revisadaEn: reviso ? iso(-Math.max(1, d - 1), 9, 0) : '', nota: reviso ? nota : '', conductorCorreo: COND[cond][1], sede: vehiculos[veh].sede };
    };
    nov('no-h01', 've-abc123', 'oscar', 125, 17, 'llanta', 39690, 'Llanta delantera derecha con un golpe en el costado', 'conductor', 38000, 'Wilson Muñoz', 'Se arregló en la vulcanizadora');
    nov('no-h02', 've-abc123', 'oscar', 90, 8, 'mantenimiento', 40260, 'Ruido en la suspensión trasera al pasar por los huecos', 'conductor', 320000, 'Wilson Muñoz', 'Se cambiaron los amortiguadores traseros');
    nov('no-h03', 've-abc123', 'oscar', 64, 14, 'choque', 41100, 'Golpe leve en el parachoques trasero al retroceder en una finca', 'conductor', 180000, 'Wilson Muñoz', 'Se cambió el plástico del parachoques');
    nov('no-h04', 've-abc123', 'oscar', 6, 17, 'otro', 45050, 'Se prende la luz de aviso del tablero al subir una pendiente', 'conductor', 0, '', '');
    nov('no-h05', 've-def456', 'hernan', 122, 9, 'rayon', 59000, 'Rayón largo en la puerta del copiloto', 'conductor', 90000, 'Wilson Muñoz', 'Se pulió y se pintó');
    nov('no-h06', 've-def456', 'hernan', 56, 15, 'llanta', 61400, 'Llanta trasera derecha muy gastada', 'conductor', 420000, 'Carolina Castillo', 'Se cambió por una nueva');
    nov('no-h07', 've-def456', 'hernan', 9, 18, 'otro', 62600, 'Se escucha un ruido al frenar', 'conductor', 0, '', '');
    nov('no-h08', 've-jkl012', 'rafael', 30, 10, 'rayon', 20650, 'Rayón pequeño en el parachoques delantero', 'conductor', 60000, 'Wilson Muñoz', 'Se pulió el parachoques');
    nov('no-h09', 've-jkl012', 'rafael', 2, 8, 'otro', 21340, 'Gotea agua del aire acondicionado dentro de la cabina', 'conductor', 0, '', '');
    nov('no-h10', 've-ghi789', 'rafael', 150, 12, 'llanta', 83750, 'Pinchazo en la vía a Maicao', 'conductor', 40000, 'Wilson Muñoz', 'Se despinchó y se revisó el aire de las otras llantas');
    nov('no-h11', 've-ghi789', 'rafael', 96, 16, 'choque', 85500, 'Roce con un poste al parquear: se rompió la farola', 'conductor', 350000, 'Wilson Muñoz', 'Se cambió la farola izquierda');
    nov('no-h12', 've-ghi789', 'rafael', 60, 10, 'mantenimiento', 86600, 'Ruido al cambiar de marcha', 'conductor', 280000, 'Carolina Castillo', 'Se revisó la caja de cambios en el taller del convenio');
    nov('no-h13', 've-ghi789', 'nadie', 20, 9, 'otro', 88000, 'Se enciende el testigo de la batería', 'Wilson Muñoz|carros', 0, 'Carolina Castillo', 'Se cambia la batería cuando salga del taller');
    nov('no-h14', 've-ghi789', 'nadie', 3, 9, 'mantenimiento', 88410, 'Cambio de batería y revisión eléctrica en el taller', 'Wilson Muñoz|carros', 420000, 'Carolina Castillo', 'Batería nueva con un año de garantía');
    nov('no-mno1', 've-mno345', 'camilo', 12, 16, 'rayon', 18230, 'Rayón pequeño en el espejo derecho al parquear', 'conductor', 55000, 'Wilson Muñoz', 'Se pulió en el taller');
    nov('no-pqr1', 've-pqr678', 'nadie', 6, 10, 'mantenimiento', 74580, 'Revisión del sistema de refrigeración en el taller', 'Ana Fuentes|carros', 290000, 'Carolina Castillo', 'Se cambió una manguera en el taller');
    nov('no-stu1', 've-stu901', 'luis', 7, 15, 'llanta', 31450, 'Se revisó la presión y se rotaron las llantas delanteras', 'conductor', 45000, 'Edwin Castaño', 'Listo en la vulcanizadora de Guamal');
    // Novedades recientes en los últimos 14 días repartidas en las 3 sedes (versión 29).
    nov('no-v29-1', 've-stu901', 'luis', 5, 17, 'mantenimiento', 31575, 'Cambio de plumillas del limpiabrisas por lluvia en vía', 'conductor', 65000, 'Edwin Castaño', 'Se cambiaron las dos plumillas en Guamal');
    nov('no-v29-2', 've-jkl012', 'rafael', 3, 14, 'llanta', 21340, 'Calibración y revisión de válvula en llanta trasera', 'conductor', 30000, 'Ana Fuentes', 'Revisada sin fuga en Riohacha');
    nov('no-v29-3', 've-mno345', 'camilo', 11, 17, 'otro', 18290, 'Bombillo de luz media izquierda fundido', 'conductor', 48000, 'Wilson Muñoz', 'Se reemplazó el bombillo el mismo día');

    // Plan de mantenimiento: cada tarea con las veces que se hizo [días atrás (negativo), km, costo]. Todo queda «al día» (los 2 que ya tocaban siguen siendo los mismos).
    const mttoH = (id, tarea, cadaKm, cadaDias, hechos) => { const u = hechos[hechos.length - 1]; return { id, tarea, cadaKm, cadaDias, ultimoKm: u[1], ultimaFecha: dias(u[0]), ultimoCosto: u[2],
      hechos: hechos.map(([f, k, c]) => ({ fecha: dias(f), km: k, costo: c })) }; };
    const PLAN = {
      've-abc123': [mttoH('mt-filtros', 'Cambio de filtros de aire y combustible', 10000, 365, [[-120, 39900, 95000]]), mttoH('mt-llantas', 'Rotación de llantas', 10000, 180, [[-95, 40250, 60000]]),
        mttoH('mt-bateria', 'Revisión de la batería', 0, 365, [[-150, 38900, 40000]])],
      've-def456': [mttoH('mt-alin', 'Alineación y balanceo', 10000, 365, [[-130, 58300, 130000]]), mttoH('mt-frenos', 'Revisión de frenos', 20000, 365, [[-75, 60600, 210000]])],
      've-jkl012': [mttoH('mt-aceite', 'Cambio de aceite', 10000, 180, [[-70, 19300, 210000]]), mttoH('mt-alin', 'Alineación y balanceo', 10000, 365, [[-60, 19600, 55000]])],
      've-ghi789': [mttoH('mt-aceite', 'Cambio de aceite y filtros', 5000, 180, [[-150, 83700, 230000], [-75, 86140, 235000]]), mttoH('mt-llantas', 'Cambio de las 4 llantas', 60000, 0, [[-120, 84820, 1480000]])]
    };
    Object.entries(PLAN).forEach(([veh, tareas]) => tareas.forEach(m => {
      vehiculos[veh].mttos.push(m);
      m.hechos.forEach(h => vehiculos[veh].historial.push(hMtto(m.tarea, h.km, -desfase(h.fecha), h.costo, 'Wilson Muñoz')));
    }));
    // Cambios de conductor y de papeles (las líneas que escribe la app). Rafael llevó el GHI 789 hasta que pasó al JKL 012 (las dos líneas van juntas, como en la app).
    vehiculos['ve-abc123'].historial.push(hDocs(165, dias(12), dias(200), 'Wilson Muñoz'));
    vehiculos['ve-ghi789'].historial.push(hAsigna(172, 'Rafael Ospino', 'Wilson Muñoz'), { fecha: iso(-45, 8, 15), texto: 'Quedó sin conductor: ahora Rafael Ospino tiene el JKL 012', por: 'Wilson Muñoz' });
    // La hoja de vida va en orden de fecha.
    Object.values(vehiculos).forEach(v => v.historial.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))));

    // ---------- REUNIONES ----------
    // La reunión guarda lo general; lo que le toca a cada rol va aparte en «necesidades» (una por tarea),
    // para que cada persona solo pueda cambiar la suya (lo piden las reglas).
    function correo(comunidad, fecha, hora, lugar) {
      return 'Asunto: Reunión con ' + comunidad + '\n\n' +
        'Buenos días.\n\n' +
        'Te confirmo la reunión con ' + comunidad + ' para el ' + fecha + ' a las ' + hora + ' en ' + lugar + '. ' +
        'Necesitamos carros para el equipo y comida para los asistentes. ' +
        'Por favor revisa lo que corresponde a tu área y avísame si falta algo.\n\n' +
        'Gracias.\n' +
        'Equipo de coordinación de reuniones';
    }
    function reunion(comunidad, n, hora, lugar, asistentes, estado, historial, extra) {
      return Object.assign({ comunidad, fecha: dias(n), hora, lugar, asistentes, jefe: 'Carolina Castillo', estado, faltan: [],
        proyecto: 'Proyecto Costa Norte', correo: correo(comunidad, dias(n), hora, lugar), historial, origen: 'correo' }, extra || {});
    }
    const reuniones = {
      're-001': reunion('Comunidad Ejemplo Norte', 6, '08:00', 'Salón comunal de Ejemplo Norte', 30, 'programada',
        [{ fecha: iso(-3, 9, 30), texto: 'Reunión creada desde el correo recibido', por: 'Agente' }, { fecha: iso(-3, 10, 5), texto: 'La Jefe la revisó y repartió las tareas', por: 'Carolina Castillo' }]),
      're-002': reunion('Comunidad Ejemplo Sur', 13, '09:30', 'Kiosco principal de Ejemplo Sur', 20, 'reprogramada',
        [{ fecha: iso(-6, 10, 0), texto: 'Reunión creada desde el correo recibido', por: 'Agente' },
          { fecha: iso(-1, 15, 20), texto: 'Cambió la fecha del ' + dias(9) + ' al ' + dias(13) + ' porque la comunidad pidió más tiempo', por: 'Carolina Castillo' }],
        { proyecto: 'Proyecto Ruta Alta' }),
      're-003': reunion('Comunidad Ejemplo Centro', -10, '10:00', 'Escuela de Ejemplo Centro', 15, 'realizada',
        [{ fecha: iso(-18, 8, 45), texto: 'Reunión creada desde el correo recibido', por: 'Agente' }, { fecha: iso(-10, 16, 0), texto: 'Acta registrada: 14 asistentes', por: 'Paola Martínez' }]),
      're-004': reunion('Comunidad Ejemplo Occidente', -1, '14:00', 'Cancha de Ejemplo Occidente', 25, 'programada',
        [{ fecha: iso(-7, 11, 0), texto: 'Reunión creada desde el correo recibido', por: 'Agente' }], { proyecto: 'Proyecto Ruta Alta' }),
      // Reuniones programadas para la semana próxima (versión 29).
      're-014': reunion('Comunidad Ejemplo Arroyo', 2, '09:00', 'Casa comunal de Ejemplo Arroyo', 26, 'programada',
        [{ fecha: iso(-3, 9, 0), texto: 'Reunión creada desde el correo recibido', por: 'Agente' }, { fecha: iso(-3, 10, 15), texto: 'La Jefe la revisó y repartió las tareas', por: 'Carolina Castillo' }], { proyecto: 'Proyecto Costa Norte' }),
      're-015': reunion('Comunidad Ejemplo Sierra', 5, '10:00', 'Kiosco de Ejemplo Sierra', 22, 'programada',
        [{ fecha: iso(-2, 11, 0), texto: 'Reunión creada desde el correo recibido', por: 'Agente' }, { fecha: iso(-2, 14, 0), texto: 'La Jefe la revisó y repartió las tareas', por: 'Carolina Castillo' }], { proyecto: 'Proyecto Ruta Alta' })
    };
    const ITEMS_LOG = ['Sonido y micrófono', 'Sillas', 'Mesas', 'Refrigerios recibidos'];
    const items = marcados => ITEMS_LOG.map((t, k) => ({ t, ok: marcados.includes(k) }));
    function nec(reunionId, tipo, detalle, cantidad, responsableRol, estado, extra) {
      const r = reuniones[reunionId];
      return Object.assign({ reunionId, comunidad: r.comunidad, fechaReunion: r.fecha, tipo, detalle, cantidad, responsableRol, estado,
        por: '', en: '', motivo: '', conductor: '', items: [], acta: null, informes: [], vehiculos: [], vehiculoId: '', placa: '' }, extra || {});
    }
    // La asistencia y el viaje son por persona: llevan el correo (de prueba) de a quién le toca.
    const deProf = nombre => { const p = window.DEMO.PERSONAS.find(x => x.rol === 'profesional' && x.nombre === nombre); return p ? { responsableCorreo: p.correo, responsableNombre: p.nombre } : {}; };
    const deCond = nombre => { const p = window.DEMO.PERSONAS.find(x => x.rol === 'conductor' && x.nombre === nombre); return p ? { responsableCorreo: p.correo, responsableNombre: p.nombre } : {}; };
    const hecho = (por, n, h) => ({ por, en: iso(n, h, 0) });
    // Lo que informan Compras, Transporte o Bodega para que la Jefe decida.
    const inf = (rol, por, texto, n, h) => ({ rol, por, texto, en: iso(n, h, 0) });
    const necesidades = {
      'ne-001': nec('re-001', 'carros', 'Dos camionetas para el equipo de campo', 2, 'jefe', 'autorizado', Object.assign({ conductor: 'Oscar Farfán, Rafael Ospino',
        vehiculos: [{ vehiculoId: 've-abc123', placa: 'ABC 123', conductor: 'Oscar Farfán' }, { vehiculoId: 've-jkl012', placa: 'JKL 012', conductor: 'Rafael Ospino' }],
        informes: [inf('carros', 'Wilson Muñoz', 'Están libres la ABC 123 y la DEF 456. Oscar puede manejar.', -2, 8)] }, hecho('Carolina Castillo', -2, 9))),
      'ne-002': nec('re-001', 'viaje', 'Llevar al equipo a la Comunidad Ejemplo Norte en el ABC 123', 1, 'conductor', 'pendiente', Object.assign({ conductor: 'Oscar Farfán', vehiculoId: 've-abc123', placa: 'ABC 123', carrosId: 'ne-001' }, deCond('Oscar Farfán'))),
      'ne-025': nec('re-001', 'viaje', 'Llevar al equipo a la Comunidad Ejemplo Norte en el JKL 012', 1, 'conductor', 'listo', Object.assign({ conductor: 'Rafael Ospino', vehiculoId: 've-jkl012', placa: 'JKL 012', carrosId: 'ne-001', responsableCorreo: CORREO_RAFAEL, responsableNombre: 'Rafael Ospino' }, hecho('Rafael Ospino', -1, 18))),
      'ne-003': nec('re-001', 'refrigerios', 'Refrigerios para 30 personas', 30, 'jefe', 'pendiente', { informes: [inf('asistente', 'Andrés Beltrán', 'En bodega hay 12 refrigerios; faltan 18 por comprar.', -1, 10)] }),
      'ne-004': nec('re-001', 'almuerzo', 'Almuerzo para 30 personas', 30, 'jefe', 'pendiente'),
      'ne-005': nec('re-001', 'logistica', 'Alistar el salón para 30 personas', 30, 'logistica', 'pendiente', { items: items([1]) }),
      'ne-006': nec('re-001', 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'pendiente', deProf('Margaret Pulido')),
      'ne-007': nec('re-001', 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'pendiente'),
      'ne-008': nec('re-002', 'carros', 'Una camioneta para el equipo', 1, 'jefe', 'pendiente'),
      'ne-009': nec('re-002', 'refrigerios', 'Refrigerios para 20 personas', 20, 'jefe', 'pendiente'),
      'ne-010': nec('re-002', 'logistica', 'Alistar el kiosco para 20 personas', 20, 'logistica', 'pendiente', { items: items([]) }),
      'ne-011': nec('re-002', 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'listo', Object.assign(deProf('Margaret Pulido'), hecho('Margaret Pulido', -1, 16))),
      'ne-012': nec('re-002', 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'pendiente'),
      'ne-013': nec('re-003', 'carros', 'Una camioneta para el equipo', 1, 'jefe', 'autorizado', Object.assign({ conductor: 'Oscar Farfán', vehiculos: [{ vehiculoId: 've-abc123', placa: 'ABC 123', conductor: 'Oscar Farfán' }] }, hecho('Carolina Castillo', -16, 10))),
      'ne-014': nec('re-003', 'viaje', 'Llevar al equipo a la Comunidad Ejemplo Centro en el ABC 123', 1, 'conductor', 'listo', Object.assign({ conductor: 'Oscar Farfán', vehiculoId: 've-abc123', placa: 'ABC 123' }, deCond('Oscar Farfán'), hecho('Oscar Farfán', -15, 8))),
      'ne-015': nec('re-003', 'almuerzo', 'Almuerzo para 15 personas', 15, 'jefe', 'autorizado', hecho('Carolina Castillo', -16, 11)),
      'ne-016': nec('re-003', 'logistica', 'Alistar la escuela para 15 personas', 15, 'logistica', 'listo', Object.assign({ items: items([0, 1, 2, 3]) }, hecho('Elkin Bruno', -11, 15))),
      'ne-017': nec('re-003', 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'listo', Object.assign(deProf('Margaret Pulido'), hecho('Margaret Pulido', -14, 9))),
      'ne-018': nec('re-003', 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'listo', Object.assign({
        acta: { asistentes: 14, inicio: '10:00', fin: '12:30', observaciones: 'Se presentó el proyecto. La comunidad pidió una segunda reunión para revisar el cronograma.', foto: '' } }, hecho('Paola Martínez', -10, 16))),
      'ne-019': nec('re-004', 'carros', 'Una camioneta para el equipo', 1, 'jefe', 'autorizado', Object.assign({ conductor: 'Hernán Brito', vehiculos: [{ vehiculoId: 've-def456', placa: 'DEF 456', conductor: 'Hernán Brito' }] }, hecho('Carolina Castillo', -6, 9))),
      'ne-020': nec('re-004', 'viaje', 'Llevar al equipo a la Comunidad Ejemplo Occidente en el DEF 456', 1, 'conductor', 'listo', Object.assign({ conductor: 'Hernán Brito', vehiculoId: 've-def456', placa: 'DEF 456', responsableCorreo: CORREO_HERNAN, responsableNombre: 'Hernán Brito' }, hecho('Hernán Brito', -5, 8))),
      'ne-021': nec('re-004', 'refrigerios', 'Refrigerios para 25 personas', 25, 'jefe', 'autorizado', hecho('Carolina Castillo', -6, 11)),
      'ne-022': nec('re-004', 'logistica', 'Alistar la cancha para 25 personas', 25, 'logistica', 'listo', Object.assign({ items: items([0, 1, 2, 3]) }, hecho('Elkin Bruno', -2, 15))),
      'ne-023': nec('re-004', 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'listo', Object.assign(deProf('Margaret Pulido'), hecho('Margaret Pulido', -4, 9))),
      'ne-024': nec('re-004', 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'pendiente'),
      // Necesidades de las reuniones programadas de la próxima semana (versión 29).
      'ne-014-carros': nec('re-014', 'carros', 'Una camioneta para el equipo', 1, 'jefe', 'pendiente'),
      'ne-014-ref': nec('re-014', 'refrigerios', 'Refrigerios para 26 personas', 26, 'jefe', 'pendiente'),
      'ne-014-log': nec('re-014', 'logistica', 'Alistar la casa comunal para 26 personas', 26, 'logistica', 'pendiente', { items: items([0, 1]) }),
      'ne-014-asist': nec('re-014', 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'listo', Object.assign(deProf('Milena Bermúdez'), hecho('Milena Bermúdez', -1, 14))),
      'ne-014-acta': nec('re-014', 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'pendiente'),
      'ne-015-carros': nec('re-015', 'carros', 'Una camioneta para el equipo', 1, 'jefe', 'pendiente'),
      'ne-015-ref': nec('re-015', 'refrigerios', 'Refrigerios para 22 personas', 22, 'jefe', 'autorizado', hecho('Carolina Castillo', -1, 11)),
      'ne-015-log': nec('re-015', 'logistica', 'Alistar el kiosco para 22 personas', 22, 'logistica', 'pendiente', { items: items([0]) }),
      'ne-015-asist': nec('re-015', 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'pendiente', deProf('Viviana Ardila')),
      'ne-015-acta': nec('re-015', 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'pendiente')
    };

    // Historia ampliada (versión 25): reuniones pasadas con todas sus tareas hechas (carros, viaje de cada conductor, comida, logística, asistencia de cada profesional y acta).
    // Lo informan Transporte (carros), Bodega y Compras (comida); lo autoriza la Jefe; cada conductor y cada profesional confirma lo suyo; Administrativo registra el acta.
    reuniones['re-003'].actaId = 'ne-018';   // la reunión ya hecha apunta a su acta, como cuando la registra Administrativo
    PASADAS.forEach(p => {
      const b = 'ne-' + p.id.slice(3), cancelada = !!p.cancelada, idC = b + '-carros', n = p.n;
      const hist = [{ fecha: iso(n - 7, 9, 30), texto: 'Reunión creada desde el correo recibido', por: 'Agente' }, { fecha: iso(n - 6, 10, 5), texto: 'La Jefe la revisó y repartió las tareas', por: 'Carolina Castillo' },
        cancelada ? { fecha: iso(n - 1, 15, 0), texto: 'Reunión cancelada: ' + p.cancelada, por: 'Carolina Castillo' } : { fecha: iso(n, 16, 0), texto: `Acta registrada: ${p.asist} asistentes`, por: p.actaPor }];
      reuniones[p.id] = reunion(p.com, n, p.hora, p.lugar, p.pers, cancelada ? 'cancelada' : 'realizada', hist, Object.assign({ proyecto: p.proy }, cancelada ? { motivo: p.cancelada } : { actaId: b + '-acta' }));
      if (cancelada) {
        necesidades[idC] = nec(p.id, 'carros', 'Una camioneta para el equipo', 1, 'jefe', 'cancelado');
        necesidades[b + '-refrigerios'] = nec(p.id, 'refrigerios', `Refrigerios para ${p.pers} personas`, p.pers, 'jefe', 'cancelado');
        return;
      }
      const vehs = p.carros.map(([v, c]) => ({ vehiculoId: v, placa: vehiculos[v].placa, conductor: c })), q = Math.floor(p.pers / 2);
      necesidades[idC] = nec(p.id, 'carros', p.carros.length === 1 ? 'Una camioneta para el equipo' : `${p.carros.length} camionetas para el equipo`, p.carros.length, 'jefe', 'autorizado',
        Object.assign({ conductor: p.carros.map(x => x[1]).join(', '), vehiculos: vehs, informes: [inf('carros', 'Wilson Muñoz', `Está libre el ${vehs[0].placa} ese día. ${p.carros[0][1].split(' ')[0]} puede manejar.`, n - 8, 8)] }, hecho('Carolina Castillo', n - 6, 9)));
      p.carros.forEach(([v, c], i) => {
        necesidades[b + '-viaje' + (i ? i + 1 : '')] = nec(p.id, 'viaje', `Llevar al equipo a la ${p.com} en el ${vehiculos[v].placa}`, 1, 'conductor', 'listo',
          Object.assign({ conductor: c, vehiculoId: v, placa: vehiculos[v].placa, carrosId: idC, responsableCorreo: CORREO_DE[c], responsableNombre: c }, hecho(c, n - 1, 8)));
      });
      necesidades[b + '-refrigerios'] = nec(p.id, 'refrigerios', `Refrigerios para ${p.pers} personas`, p.pers, 'jefe', 'autorizado',
        Object.assign({ informes: [inf('asistente', 'Andrés Beltrán', `En bodega hay ${q} refrigerios; faltan ${p.pers - q} por comprar.`, n - 7, 10)] }, hecho('Carolina Castillo', n - 6, 11)));
      necesidades[b + '-almuerzo'] = nec(p.id, 'almuerzo', `Almuerzo para ${p.pers} personas`, p.pers, 'jefe', 'autorizado',
        Object.assign({ informes: [inf('compras', 'Fredy Torres', 'Ya se pidió el almuerzo para todos en el restaurante de siempre.', n - 7, 11)] }, hecho('Carolina Castillo', n - 6, 11)));
      necesidades[b + '-logistica'] = nec(p.id, 'logistica', `Alistar el lugar para ${p.pers} personas`, p.pers, 'logistica', 'listo', Object.assign({ items: items([0, 1, 2, 3]) }, hecho(p.logi, n - 1, 15)));
      p.profes.forEach((nombre, i) => {
        necesidades[b + '-asistencia' + (i + 1)] = nec(p.id, 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'listo', Object.assign(deProf(nombre), hecho(nombre, n - 3, 9)));
      });
      (p.noVa || []).forEach((nombre, i) => {
        necesidades[b + '-nova' + (i + 1)] = nec(p.id, 'asistencia', 'Confirmar si vas a la reunión', 0, 'profesional', 'no-va', Object.assign(deProf(nombre), hecho(nombre, n - 3, 9), { motivo: 'Tiene otra visita ese día' }));
      });
      necesidades[b + '-acta'] = nec(p.id, 'acta', 'Registrar el acta y el formato diario', 0, 'administrativo', 'listo',
        Object.assign({ acta: { asistentes: p.asist, inicio: p.inicio, fin: p.fin, observaciones: p.obs, foto: p.conFoto ? FOTO : '' } }, hecho(p.actaPor, n, 16)));
    });

    // ---------- AVISOS ----------
    function aviso(para, titulo, texto, en, modulo, sede) {
      const a = { para, titulo, texto, en, modulo, leido: {} };
      if (sede) a.sede = sede;
      return a;
    }
    const avisos = {
      'av-001': aviso('coordcompras', 'Compra por autorizar', 'Andrés Beltrán pide comprar botas de seguridad talla 40, que están agotadas.', iso(0, 8, 15), 'inventario'),
      'av-007': aviso('coordcompras', 'Compra por autorizar', 'Carolina Castillo pide comprar 6 unidades de mouse inalámbrico (aprox. $ 180.000).', iso(0, 8, 20), 'inventario'),
      'av-012': aviso('gerente', 'Compra por autorizar (segundo paso)', 'Mauricio Giraldo autorizó los portátiles para el equipo de campo por $ 6.800.000 y la pasa a tu decisión.', iso(-2, 15, 10), 'inventario'),
      'av-009': aviso('equipos', 'Equipos en Recibidos', 'Hay 3 equipos en Recibidos esperando revisión: DEMO-0010, DEMO-0011 y DEMO-0012.', iso(0, 7, 45), 'equipos', 'Bogotá'),
      'av-010': aviso('logistica', 'Reunión próxima', 'La reunión en la Comunidad Ejemplo Norte es en 6 días: hay que alistar refrigerios, almuerzo y sonido.', iso(-1, 16, 0), 'reuniones'),
      'av-011': aviso('administrativo', 'Acta por registrar', 'La reunión de ayer en la Comunidad Ejemplo Occidente ya pasó: registra el acta y el formato diario.', iso(0, 7, 30), 'reuniones'),
      'av-008': aviso('compras', 'Compra autorizada: hay que comprar', 'Mauricio Giraldo autorizó comprar 8 resmas de papel carta.', iso(-4, 15, 5), 'inventario'),
      'av-002': aviso('coordcompras', 'Compra sin autorización', 'Se compró algo sin autorización: garrafones de agua.', iso(-5, 17, 40), 'inventario'),
      'av-003': aviso('carros', 'SOAT por vencer', 'El SOAT del ABC 123 vence en 12 días.', iso(-1, 7, 30), 'vehiculos', 'Bogotá'),
      'av-004': aviso('jefe', 'Novedad en un carro', 'Oscar Farfán reportó un rayón en el ABC 123.', iso(-2, 18, 10), 'vehiculos', 'Bogotá'),
      'av-005': aviso('todos', 'Bienvenido a la demo', 'Bienvenido a la demo. Aquí todos los datos son inventados, puedes probar todo con calma.', iso(0, 7, 0), 'inicio'),
      'av-006': aviso('asistente', 'Pedidos de material por entregar', `Tienes ${Object.values(solicitudes).filter(x => x.estado === 'pendiente').length} pedidos de material por entregar.`, iso(-1, 17, 10), 'inventario'),
      // Historia ampliada: la compra de cascos que pidió Compras y el jabón que ya autorizó la Coordinadora.
      'av-013': aviso('coordcompras', 'Compra por autorizar', 'Fredy Torres pide comprar 6 unidades de cascos de seguridad (aprox. $ 168.000).', iso(-1, 9, 10), 'inventario'),
      'av-014': aviso('compras', 'Compra autorizada: hay que comprar', 'Mauricio Giraldo autorizó comprar 6 galones de jabón líquido.', iso(-2, 15, 5), 'inventario')
    };

    // Disponibilidad: por cada artículo solo si HAY o NO HAY (sin cantidad, costo, mínimo ni máximo). Es lo único que ve quien solo pide material.
    const disponibilidad = {};
    Object.entries(articulos).forEach(([id, a]) => { disponibilidad[id] = { nombre: a.nombre, categoria: a.categoria, unidad: a.unidad, bodega: a.bodega, codigo: a.codigo || '', hay: a.cantidad > 0 }; });

    // ---------- INFORMES SEMANALES (coordinadores y TI, para la reunión del miércoles; versión 30) ----------
    // Semana de la reunión en hora de Colombia (UTC-5): miércoles a martes, igual que Informes.periodo('semana').
    const colD = new Date(base.getTime() - 5 * 3600000);
    const hoyColUtc = new Date(Date.UTC(colD.getUTCFullYear(), colD.getUTCMonth(), colD.getUTCDate()));
    const isoCol = d => d.getUTCFullYear() + '-' + dos(d.getUTCMonth() + 1) + '-' + dos(d.getUTCDate());
    const sumarCol = (d, n) => { const x = new Date(d.getTime()); x.setUTCDate(x.getUTCDate() + n); return x; };
    const dowCol = hoyColUtc.getUTCDay();   // 0=dom .. 3=mié .. 6=sáb
    const semIniD = dowCol === 3 ? sumarCol(hoyColUtc, -7) : sumarCol(hoyColUtc, -((dowCol - 3 + 7) % 7));
    const semIni = isoCol(semIniD), semFin = isoCol(sumarCol(semIniD, 6));
    const semAntIniD = sumarCol(semIniD, -7), semAntIni = isoCol(semAntIniD), semAntFin = isoCol(sumarCol(semAntIniD, 6));
    const claveAutor = c => String(c || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const informesSemanales = {};
    const agregarInfSem = (sI, sF, rol, nombre, cargo, area, estado, dCr, dAc, dEn, extra) => {
      const autor = correoDe(rol, nombre);
      if (!autor) return;
      informesSemanales[`${sI}_${claveAutor(autor)}`] = Object.assign({
        autor, nombre, cargo, area, semanaIni: sI, semanaFin: sF,
        hecho: '', pendiente: '', problemas: '', recomendaciones: '', temas: '',
        cifras: [], estado, creado: dCr, actualizado: dAc, enviado: estado === 'enviado' ? dEn : null
      }, extra || {});
    };
    agregarInfSem(semIni, semFin, 'coordcompras', 'Mauricio Giraldo', 'Coord. Compras', 'Abastecimiento', 'enviado', iso(-2, 10, 0), iso(-1, 15, 20), iso(-1, 15, 20), {
      hecho: 'Se autorizaron las compras urgentes de papelería y aseo para Guamal, se cerraron las reposiciones de EPP para Riohacha y se revisó el historial de precios con Ferretería El Faro.',
      pendiente: 'Quedan 2 pedidos de compra por autorizar (botas de seguridad talla 40 y mouse inalámbricos) y el seguimiento a la compra de portátiles con Gerencia general.',
      problemas: 'Se registró una compra de garrafones de agua sin autorización previa; falta cerrar la revisión del soporte con el área que la pagó.',
      recomendaciones: 'Mantener un proveedor alterno en Riohacha para reposiciones de EPP y evitar compras de última hora sin orden.',
      temas: 'Aprobar la compra de los 2 portátiles nuevos por $ 6.800.000 para los proyectos de campo.',
      cifras: [{ t: 'Pedidos revisados', v: '7' }, { t: 'Ahorro en cotizaciones', v: '6 %' }]
    });
    agregarInfSem(semIni, semFin, 'carros', 'Wilson Muñoz', 'Coord. Transporte', 'Vehículos', 'enviado', iso(-2, 11, 15), iso(-1, 16, 10), iso(-1, 16, 10), {
      hecho: 'Se coordinaron los viajes de campo en Bogotá, Riohacha y Guamal, se cerró el cambio de batería del GHI 789 y se aprobaron las reservas programadas de la semana.',
      pendiente: 'Quedan 3 novedades abiertas por revisar y el seguimiento al PQR 678 que sigue en taller en Riohacha.',
      problemas: 'El SOAT del ABC 123 vence en 12 días y se detectó un rendimiento de combustible bajo en el DEF 456.',
      recomendaciones: 'Renovar el SOAT del ABC 123 esta misma semana y revisar calibración de llantas y filtros del DEF 456.',
      temas: 'Confirmar fecha de salida del taller del PQR 678 para cubrir las reuniones de la próxima semana en Riohacha.',
      cifras: [{ t: 'Carros operando hoy', v: '6 de 7' }, { t: 'Novedades cerradas', v: '3' }]
    });
    agregarInfSem(semIni, semFin, 'soporte', 'Ángel Ortiz', 'Asistente TI', 'Equipos', 'enviado', iso(-2, 14, 0), iso(-1, 16, 40), iso(-1, 16, 40), {
      hecho: 'Se revisaron 4 actas de entrega y devolución en las tres sedes, se completaron 3 tareas programadas de mantenimiento y backup, y se verificaron los equipos devueltos de las últimas brigadas.',
      pendiente: 'Hay 3 equipos en Recibidos esperando alistamiento, 3 actas pendientes de revisión y 1 acta con error de cédula por corregir.',
      problemas: 'El portátil DEMO-0012 presenta apagados por calentamiento y daño de pantalla; el arreglo supera el valor de reposición.',
      recomendaciones: 'Reutilizar los portátiles disponibles en bodega antes de nuevas compras y programar mantenimiento a los equipos con más de 6 meses.',
      temas: 'Aprobar la baja definitiva del portátil DEMO-0012 y definir renovación de equipos con garantía por vencer.',
      cifras: [{ t: 'Actas revisadas', v: '4' }, { t: 'Equipos verificados', v: '15' }]
    });
    agregarInfSem(semIni, semFin, 'profesional', 'Margaret Pulido', 'Coordinador SGI', 'SGI y HSE', 'enviado', iso(-1, 11, 0), iso(-1, 17, 5), iso(-1, 17, 5), {
      hecho: 'Se cerraron las visitas de seguimiento ambiental y de seguridad en la Comunidad Ejemplo Occidente, se actualizó la matriz de riesgos de campo y se revisaron los formatos diarios.',
      pendiente: 'Falta consolidar el acta de la reunión en Comunidad Ejemplo Occidente y preparar las charlas HSE de las visitas de la próxima semana.',
      problemas: 'Dos integrantes de campo reportaron falta de botas de seguridad talla 40 antes de la salida del viernes.',
      recomendaciones: 'Confirmar las dotaciones de EPP con 5 días de anticipación a cada salida a comunidad.',
      temas: 'Definir el cronograma de auditoría interna SGI del próximo mes con Gerencia y Abastecimiento.',
      cifras: [{ t: 'Inspecciones HSE hechas', v: '5' }, { t: 'Incidentes reportados', v: '0' }]
    });
    agregarInfSem(semIni, semFin, 'profesional', 'Luisa Quintero', 'Coord. Licitaciones', 'Gerencia de Proyectos', 'borrador', iso(-1, 14, 30), iso(-1, 14, 45), null, {
      hecho: 'Avance en la revisión de pliegos del proceso Costa Norte fase 2 y recopilación de certificados de experiencia.',
      pendiente: 'Falta confirmar póliza de seriedad con Financiera antes de enviar el informe.'
    });
    // Semana anterior (2 informes enviados para mostrar historial y comparación)
    agregarInfSem(semAntIni, semAntFin, 'coordcompras', 'Mauricio Giraldo', 'Coord. Compras', 'Abastecimiento', 'enviado', iso(-9, 10, 30), iso(-8, 16, 0), iso(-8, 16, 0), {
      hecho: 'Se tramitaron las compras de cables HDMI y vasos desechables para reuniones, y se actualizaron los datos de contacto de 3 proveedores.',
      pendiente: 'Cotizar reposición de guantes de vaqueta y botas talla 40 para la semana siguiente.',
      problemas: 'Demora de 2 días en respuesta de cotización de papelería en Bogotá.',
      recomendaciones: 'Agrupar los pedidos de papelería al inicio de cada quincena.',
      temas: 'Revisar el tope mensual de compras rápidas de cafetería y aseo.',
      cifras: [{ t: 'Compras cerradas', v: '4' }]
    });
    agregarInfSem(semAntIni, semAntFin, 'carros', 'Wilson Muñoz', 'Coord. Transporte', 'Vehículos', 'enviado', iso(-9, 11, 0), iso(-8, 16, 30), iso(-8, 16, 30), {
      hecho: 'Se cubrieron todas las salidas de campo en Bogotá, Riohacha y Guamal sin retrasos y se cerró la novedad del espejo del MNO 345.',
      pendiente: 'Ingresar el PQR 678 a revisión de refrigeración en Riohacha.',
      problemas: 'Ruido reportado en frenos del DEF 456 pendiente de diagnóstico.',
      recomendaciones: 'Programar revisión preventiva de frenos antes de los recorridos largos en la alta Guajira.',
      temas: 'Definir taller alterno de respaldo en Riohacha.',
      cifras: [{ t: 'Viajes cumplidos', v: '9' }]
    });

    // F1. El código es el id. Los dos correos quedan reservados para los perfiles de la fase siguiente.
    const proyectos = {};
    function proyecto(codigo, nombre, estado, sede, presupuesto, coordinadorNombre = '', alias = '') {
      const por = 'Jefe de prueba', en = iso(-220, 9, 0);
      proyectos[codigo] = { codigo, nombre, estado, sede, presupuesto, coordinadorNombre,
        coordinadorCorreo: alias ? 'coordproyecto.' + alias + '@example.com' : '',
        inicio: dias(-220), fin: dias(120), cliente: '', por, en, historial: [{ fecha: en, texto: 'Creó el proyecto', por }] };
    }
    proyecto('PCN-01', 'Costa Norte', 'campo', 'Riohacha', 45000000, 'Sara Arenas', 'sara');
    proyecto('PRA-02', 'Ruta Alta', 'activo', 'Guamal', 2500000, 'Nicolás Prado', 'nicolas');
    proyecto('CPV-03', 'Consulta Previa Valle', 'activo', 'Bogotá', 0, 'Sara Arenas', 'sara');
    proyecto('OFI-00', 'Oficina', 'activo', 'Bogotá', 0);
    const asignar = (x, codigo) => {
      x.proyectoId = codigo;
      x.proyecto = codigo + ' · ' + proyectos[codigo].nombre;
    };
    for (const col of [equipos, hojas, solicitudes, movimientos]) {
      for (const x of Object.values(col)) {
        if (x.proyecto === 'Proyecto Costa Norte') asignar(x, 'PCN-01');
        if (x.proyecto === 'Proyecto Ruta Alta') asignar(x, 'PRA-02');
      }
    }
    for (const id of ['co-001', 'co-003', 'co-007', 'co-018']) asignar(compras[id], 'PCN-01');
    for (const id of ['co-010', 'co-019']) asignar(compras[id], 'PRA-02');
    for (const m of Object.values(movimientos)) {
      const c = compras[m.compraId];
      if (m.tipo === 'entrada' && c && c.proyectoId) asignar(m, c.proyectoId);
    }
    // Ejemplos que ya pasaron por la revisión del proyecto.
    for (const id of ['co-001', 'co-003', 'co-019']) {
      const c = compras[id], p = proyectos[c.proyectoId];
      c.confirmaCorreo = p.coordinadorCorreo;
      c.fechaConfirmacion = c.fechaPedido;
      c.totalConfirmado = c.valorAprox;
      c.proveedorSug = id === 'co-003' ? 'Papelería Central' : 'Ferretería El Faro';
    }
    const existenciasProyecto = {};
    for (const [id, d] of Object.entries(disponibilidad)) existenciasProyecto[id] = { ...d, cantidad: articulos[id].cantidad };
    return { existenciasProyecto, proyectos, equipos, hojas, tareasEq, compras, proveedores, vehiculos, novedades, entregas, tanqueos, reservas, reuniones, necesidades, avisos, articulos, movimientos, solicitudes, kits, disponibilidad, informesSemanales };
  }

  window.DatosDemo = Object.freeze({ VERSION: 33, generar, ITEMS_LOG: ['Sonido y micrófono', 'Sillas', 'Mesas', 'Refrigerios recibidos'] });
})();
