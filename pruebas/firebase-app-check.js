// Firebase falso (solo pruebas): registra cómo se inicializó App Check.
export class ReCaptchaV3Provider {
  constructor(llave) {
    this.llave = llave;
  }
}

export function initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled }) {
  window.__fbAppCheck = { app: app.name, llave: provider.llave, isTokenAutoRefreshEnabled };
}
