/* Datos del proyecto de Firebase de la DEMO (ID del proyecto: fir-app-control-d8494). No son secretos: son los mismos que van dentro de la página.
   Lo que protege la información son las reglas de firestore.rules y las cuentas de Authentication.
   Para llenarlo: Firebase > rueda de Configuración del proyecto (Project settings) > General > Tus apps (Your apps) > Configuración del SDK (SDK setup and configuration) > Configuración (Config). */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyAo58h-I2Ejfa_fINZtXpwTe4iEjBbCxLg",
  authDomain: "fir-app-control-d8494.firebaseapp.com",
  projectId: "fir-app-control-d8494",
  storageBucket: "fir-app-control-d8494.firebasestorage.app",
  messagingSenderId: "433360043841",
  appId: "1:433360043841:web:da6dc035b1f025eb572bc0"
};

/* Personas de prueba (clave pública). Para uso real con datos de la empresa: pon false. Así no se muestran ni en la entrada ni en el menú,
   y además la Jefe las apaga en Firebase (Personas y permisos > Seguridad), que es lo que las reglas hacen cumplir. */
window.PERSONAS_PRUEBA = true;

// Correo de n8n: usa 'gmail' o 'outlook'. El nombre del remitente se aplica en Gmail.
window.N8N_CORREO = 'gmail';
window.N8N_REMITENTE = 'Control';

// Apagado en la demo para no interrumpir la presentación ni las pruebas. En la app real va prendido.
window.AVISO_PRIVACIDAD = false;
// Quién responde por los datos y a qué correo se mandan consultas y reclamos (salen en el aviso). Vacío = «POR DEFINIR».
window.AVISO_RESPONSABLE = '';
window.AVISO_CORREO = '';

// Muestra el ingreso con Google. En la app real, pon false.
window.ENTRAR_CON_GOOGLE = true;

// App Check ayuda a Firebase a reconocer las solicitudes de la app. Vacío = apagado.
// Crea la llave del sitio en la consola de reCAPTCHA v3 y pégala aquí.
// Antes de prender «Enforce» (hacer cumplir) en Firebase, prueba la app. Ver SEGURIDAD.md.
window.APPCHECK_SITE_KEY = '';

/* Avisos al teléfono (Web Push, gratis) con el Worker "avisos-demo" de Cloudflare.
     url:   la dirección del Worker avisos-demo.
     vapid: la llave PÚBLICA de generar-llaves.html (no es secreta; la privada está solo en Cloudflare como VAPID_D). */
window.AVISOS_DEMO = {
  url: "https://avisos-demo.jrivadeneiramejia1.workers.dev",
  vapid: "BM7_pE-Z6EtHdsDWdW48Q4Sh3-wipaXFKCcFMph30Qe8P8FsqTxfiOQF0ViK-nQQVa_LApA7bH-qIcyq8ryPqEE"
};
// Agente de reuniones (Worker «agente-demo» en Cloudflare con Gemini). Vacío = se usa la respuesta de respaldo de cada correo.
window.AGENTE_DEMO = { url: "https://agente-demo.jrivadeneiramejia1.workers.dev" };
// Lectura de pedidos pegados con Gemini (solo en la demo con datos inventados).
// En la app real va en false porque Gemini gratis puede usar los datos que se envían.
window.IA_PEDIDOS = true;
