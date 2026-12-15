// Ayudante común de pruebas para interactuar con el componente «desplegable con buscador» (combo.js).
const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Abre un desplegable buscándolo por el texto visible de su <label> (o aria-label),
    y elige la opción cuyo texto coincida (exacto o que empiece/contenga `opcion`, sin mayúsculas ni tildes).
    `raiz` opcional: selector CSS del contenedor donde buscar el desplegable (por ejemplo '#invContenido'). */
export async function escoger(page, etiqueta, opcion, raiz = '') {
  const btnId = await page.evaluate(({ etq, r }) => {
    const n = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const scope = r ? document.querySelector(r) : document;
    if (!scope) return null;
    const ne = n(etq);
    // 1. Por <label for="...">
    for (const l of scope.querySelectorAll('label[for]')) {
      if (l.offsetParent === null) continue;
      if (n(l.textContent) === ne || n(l.textContent).includes(ne)) {
        const b = document.getElementById(l.getAttribute('for'));
        if (b && b.matches('button.combo-btn') && b.offsetParent !== null) return b.id;
      }
    }
    // 2. Por aria-label del botón combo
    for (const b of scope.querySelectorAll('button.combo-btn')) {
      if (b.offsetParent === null) continue;
      const al = n(b.getAttribute('aria-label') || '');
      if (al === ne || al.includes(ne)) return b.id;
    }
    return null;
  }, { etq: etiqueta, r: raiz });
  if (!btnId) throw new Error(`escoger: no encontré el desplegable «${etiqueta}»${raiz ? ' en ' + raiz : ''}`);
  await page.click(`#${btnId}`);
  await page.waitForSelector('.combo-panel [role="option"]', { timeout: 4000 });
  const ok = await page.evaluate(opBusc => {
    const n = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const no = n(opBusc);
    const ops = [...document.querySelectorAll('.combo-panel [role="option"]:not([aria-disabled="true"])')];
    const el = ops.find(x => n(x.textContent) === no)
      || ops.find(x => n(x.textContent).startsWith(no + ' ('))
      || ops.find(x => n(x.textContent).startsWith(no))
      || ops.find(x => n(x.textContent).includes(no));
    if (!el) return { ok: false, disponibles: ops.map(x => x.textContent.trim()) };
    el.click();
    return { ok: true };
  }, opcion);
  if (!ok.ok) throw new Error(`escoger: en «${etiqueta}» no encontré «${opcion}» (disponibles: ${(ok.disponibles || []).join(', ')})`);
}

/** Igual que escoger(), pero partiendo del selector del <select> original (ej. '#invSub-bodega' o '#vehContenido select[data-sede-sel]'). */
export async function escogerSelect(page, selCss, opcion) {
  const btnId = await page.evaluate(q => {
    const s = document.querySelector(q);
    if (!s || !s.id) return null;
    const b = document.getElementById(s.id + '-combo');
    return b && b.offsetParent !== null ? b.id : null;
  }, selCss);
  if (!btnId) throw new Error(`escogerSelect: no encontré botón combo para ${selCss}`);
  await page.click(`#${btnId}`);
  await page.waitForSelector('.combo-panel [role="option"]', { timeout: 4000 });
  const ok = await page.evaluate(opBusc => {
    const n = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const no = n(opBusc);
    const ops = [...document.querySelectorAll('.combo-panel [role="option"]:not([aria-disabled="true"])')];
    const el = ops.find(x => n(x.textContent) === no)
      || ops.find(x => n(x.textContent).startsWith(no + ' ('))
      || ops.find(x => n(x.textContent).startsWith(no))
      || ops.find(x => n(x.textContent).includes(no));
    if (!el) return { ok: false, disponibles: ops.map(x => x.textContent.trim()) };
    el.click();
    return { ok: true };
  }, opcion);
  if (!ok.ok) throw new Error(`escogerSelect: en ${selCss} no encontré «${opcion}» (disponibles: ${(ok.disponibles || []).join(', ')})`);
}

export { norm };
