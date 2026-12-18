// Sube la versión aquí y en avisoVersionMin() de firestore.rules si cambia el texto aprobado.
window.AVISO_PRIVACIDAD_TEXTO = {
  version: 1,
  borrador: true,
  titulo: 'Aviso de privacidad y autorización',
  intro: 'Antes de entrar, lee qué datos usa la app de control, para qué se usan y cómo puedes ejercer tus derechos.',
  secciones: [
    {
      titulo: 'Quién responde por tus datos',
      parrafos: [
        // El responsable y el correo salen de config.js (cada app pone los suyos; la demo los deja vacíos).
        'Responsable del tratamiento: ' + String(window.AVISO_RESPONSABLE || '[POR DEFINIR: nombre del responsable]').replace(/\.+$/, '') + '.',
        'Correo de atención para consultas, quejas y reclamos: ' + (window.AVISO_CORREO || '[POR DEFINIR: correo para quejas y reclamos]') + '.'
      ]
    },
    {
      titulo: 'Qué datos guarda la app',
      parrafos: [
        'La cuenta guarda tu nombre, cargo o rol, correo y sede. Las actas de equipos incluyen cédula y firma.',
        'Se guardan fotos con fecha y ubicación (GPS) de vehículos, novedades y facturas, además de los viajes y tanqueos de los conductores.',
        'La app registra quién hizo cada operación, como los movimientos de bodega y los cambios de permisos.'
      ]
    },
    {
      titulo: 'Para qué se usan y quién los ve',
      parrafos: [
        'Se usan para controlar los equipos, la bodega, los vehículos y las reuniones de la empresa, cuidar su seguridad y poder revisar quién hizo cada operación.',
        'Cada persona ve los datos necesarios para su trabajo según su rol y los permisos de su cuenta.'
      ]
    },
    {
      titulo: 'Tus derechos',
      parrafos: [
        'Puedes conocer, corregir y actualizar tus datos, y pedir que se eliminen. Envía tu solicitud al correo de atención indicado arriba.',
        'El historial de bodega y la auditoría de permisos se conservan. Si se suprime el nombre, el registro queda sin identificar a la persona por su nombre.'
      ]
    },
    {
      titulo: 'Datos en servidores fuera de Colombia',
      parrafos: [
        'Firebase, de Google, guarda la base de datos y las cuentas en servidores fuera de Colombia. Cloudflare también guarda fuera del país los datos que usa para enviar avisos al teléfono.'
      ]
    }
  ],
  casilla: 'He leído el aviso de privacidad y autorizo el tratamiento de mis datos personales como se describe'
};
