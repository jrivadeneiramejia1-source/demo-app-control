/* combo.js — Componente único «desplegable con buscador» (select único, select multiple y modo libre input[list]).
   Mejora progresiva: el <select> (o <input>) original sigue en el DOM con su mismo id y eventos input/change.
   Expone window.Combo (congelado): controlVisible(el), refrescar(el), cerrar(), abierto(). */
(function () {
  'use strict';

  const esH = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const ico = n => (window.ico ? window.ico(n) : '');
  const esTactil = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const instancias = new WeakMap(); // select/input -> instancia
  let seq = 0;
  let activo = null; // instancia actualmente abierta

  const descVal = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const descIdx = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  const descDis = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'disabled');
  const focusOrig = HTMLElement.prototype.focus;

  function textoEtiqueta(el, btn) {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const lblBy = (btn && btn.getAttribute('aria-labelledby')) || el.getAttribute('aria-labelledby');
    if (lblBy) {
      const t = lblBy.split(/\s+/).map(id => { const x = document.getElementById(id); return x ? x.textContent.trim() : ''; }).filter(Boolean).join(' ');
      if (t) return t;
    }
    if (btn && btn.id) {
      const l = document.querySelector(`label[for="${CSS.escape(btn.id)}"]`);
      if (l) return l.textContent.trim();
    }
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) return l.textContent.trim();
    }
    const env = el.closest('label');
    if (env) {
      const partes = [];
      env.childNodes.forEach(n => { if (n.nodeType === 3) partes.push(n.textContent.trim()); });
      const t = partes.filter(Boolean).join(' ');
      if (t) return t;
    }
    return 'Opciones';
  }

  function anfitrionDe(el) {
    const bd = el.closest('.backdrop');
    if (bd && !bd.hidden) return bd;
    const cp = el.closest('.cons-panel.abierto');
    if (cp) return cp;
    return document.body;
  }

  function rectViewport() {
    const vv = window.visualViewport;
    if (vv) {
      return {
        top: vv.offsetTop,
        left: vv.offsetLeft,
        width: vv.width,
        height: vv.height,
        right: vv.offsetLeft + vv.width,
        bottom: vv.offsetTop + vv.height
      };
    }
    return { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight, right: window.innerWidth, bottom: window.innerHeight };
  }

  /* ---------- Instancia de <select> (único y múltiple) ---------- */
  function leerOpcionesSelect(sel) {
    const out = [];
    for (const nodo of sel.children) {
      if (nodo.tagName === 'OPTGROUP') {
        const grp = nodo.label || '';
        const grpDis = !!nodo.disabled;
        for (const op of nodo.children) {
          if (op.tagName !== 'OPTION') continue;
          out.push({
            value: op.value,
            texto: (op.textContent || '').trim(),
            grupo: grp,
            disabled: grpDis || op.disabled,
            selected: op.selected,
            el: op
          });
        }
      } else if (nodo.tagName === 'OPTION') {
        out.push({
          value: nodo.value,
          texto: (nodo.textContent || '').trim(),
          grupo: '',
          disabled: nodo.disabled,
          selected: nodo.selected,
          el: nodo
        });
      }
    }
    return out;
  }

  function montarSelect(sel) {
    if (!sel || sel.tagName !== 'SELECT') return;
    if (sel.dataset.combo === 'no' || sel.dataset.comboListo === '1') return;
    if (!sel.parentNode) return;
    sel.dataset.comboListo = '1';

    if (!sel.id) sel.id = 'combo-sel-' + (++seq);
    const idBase = sel.id;
    const btnId = idBase + '-combo';
    const listId = idBase + '-lista';

    const estabaEnfocado = document.activeElement === sel;
    const wrap = document.createElement('div');
    wrap.className = 'combo';
    wrap.dataset.comboEnv = '1';
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);

    sel.classList.add('combo-nativo');
    sel.setAttribute('tabindex', '-1');
    sel.setAttribute('aria-hidden', 'true');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'combo-btn';
    btn.id = btnId;
    btn.setAttribute('role', 'combobox');
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
    if (sel.getAttribute('aria-labelledby')) btn.setAttribute('aria-labelledby', sel.getAttribute('aria-labelledby'));
    if (sel.getAttribute('aria-describedby')) btn.setAttribute('aria-describedby', sel.getAttribute('aria-describedby'));
    if (sel.getAttribute('aria-invalid') === 'true') {
      btn.setAttribute('aria-invalid', 'true');
      sel.removeAttribute('aria-invalid');
    }
    btn.innerHTML = '<span class="combo-val"></span><span class="combo-flecha" aria-hidden="true"></span>';
    wrap.appendChild(btn);
    if (estabaEnfocado && !sel.disabled) focusOrig.call(btn, { preventScroll: true });

    // Apuntar <label for="idBase"> al botón visible
    const labels = document.querySelectorAll(`label[for="${CSS.escape(idBase)}"]`);
    labels.forEach(l => {
      l.setAttribute('for', btnId);
      l.dataset.comboFor = idBase;
    });

    const valSpan = btn.querySelector('.combo-val');
    const inst = {
      tipo: 'select',
      el: sel,
      wrap,
      btn,
      listId,
      panel: null,
      busc: null,
      listaEl: null,
      avisoEl: null,
      abierto: false,
      filtro: '',
      visibles: [],
      idxActivo: -1,
      hojaEscuchada: null,
      mo: null,
      refrescar() {
        const multiple = sel.multiple;
        btn.disabled = sel.disabled;
        const ops = leerOpcionesSelect(sel);
        if (multiple) {
          const hab = ops.filter(o => !o.disabled);
          const marc = hab.filter(o => o.selected);
          let txt;
          if (!hab.length || !marc.length) txt = sel.dataset.ningunaTxt || 'Ninguna';
          else if (marc.length === hab.length) txt = sel.dataset.todasTxt || 'Todas';
          else txt = `${marc.length} de ${hab.length}`;
          valSpan.textContent = txt;
          valSpan.classList.toggle('vacio', marc.length === 0);
          btn.title = marc.length ? marc.map(o => o.texto).join(', ') : txt;
        } else {
          const op = sel.options[sel.selectedIndex] || ops.find(o => o.selected) || ops[0];
          const txt = op ? op.textContent.trim() : (sel.dataset.placeholder || 'Escoger…');
          valSpan.textContent = txt;
          valSpan.classList.toggle('vacio', !op);
          btn.title = txt;
        }
        if (inst.abierto) pintarLista(inst);
      },
      abrir(conLetra) { abrirPanel(inst, conLetra); },
      cerrar(devolverFoco) { cerrarPanel(inst, devolverFoco); },
      destruir() {
        if (inst.abierto) cerrarPanel(inst, false);
        if (inst.mo) { inst.mo.disconnect(); inst.mo = null; }
        instancias.delete(sel);
      }
    };
    instancias.set(sel, inst);

    // Sincronizar asignaciones directas a .value, .selectedIndex, .disabled y .focus()
    if (descVal && descVal.set) {
      Object.defineProperty(sel, 'value', {
        configurable: true,
        get() { return descVal.get.call(this); },
        set(v) { descVal.set.call(this, v); inst.refrescar(); }
      });
    }
    if (descIdx && descIdx.set) {
      Object.defineProperty(sel, 'selectedIndex', {
        configurable: true,
        get() { return descIdx.get.call(this); },
        set(v) { descIdx.set.call(this, v); inst.refrescar(); }
      });
    }
    if (descDis && descDis.set) {
      Object.defineProperty(sel, 'disabled', {
        configurable: true,
        get() { return descDis.get.call(this); },
        set(v) { descDis.set.call(this, v); btn.disabled = !!v; }
      });
    }
    Object.defineProperty(sel, 'focus', {
      configurable: true,
      value(opts) {
        if (btn && btn.isConnected && !btn.disabled) focusOrig.call(btn, opts);
        else focusOrig.call(sel, opts);
      }
    });

    sel.addEventListener('change', () => inst.refrescar());
    inst.mo = new MutationObserver(() => inst.refrescar());
    inst.mo.observe(sel, { childList: true, subtree: true, attributes: true, characterData: true, attributeFilter: ['disabled', 'selected', 'label', 'aria-label'] });

    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      if (inst.abierto) inst.cerrar(false);
      else inst.abrir('');
    });

    btn.addEventListener('keydown', e => {
      if (btn.disabled) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!inst.abierto) {
          inst.abrir('');
        } else {
          moverActivo(inst, e.key === 'ArrowDown' ? 1 : -1);
        }
        return;
      }
      if (e.key === 'Home' && inst.abierto) { e.preventDefault(); moverExtremo(inst, false); return; }
      if (e.key === 'End' && inst.abierto) { e.preventDefault(); moverExtremo(inst, true); return; }
      if (e.key === 'Enter' || e.key === ' ') {
        if (inst.abierto) {
          if (e.key === 'Enter' || (e.key === ' ' && sel.multiple)) {
            e.preventDefault();
            elegirActivo(inst);
            return;
          }
        } else {
          e.preventDefault();
          inst.abrir('');
          return;
        }
      }
      if (e.key === 'Tab' && inst.abierto) {
        inst.cerrar(false);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!inst.abierto) inst.abrir(e.key);
        else if (inst.busc) {
          inst.busc.focus();
          inst.busc.value += e.key;
          inst.filtro = inst.busc.value;
          inst.idxActivo = -1;
          pintarLista(inst);
          recolocar(inst);
        }
      }
    });

    inst.refrescar();
  }

  /* ---------- Instancia de <input list="..."> (modo libre R5) ---------- */
  function leerOpcionesDatalist(dlId) {
    const dl = dlId ? document.getElementById(dlId) : null;
    if (!dl) return [];
    const out = [];
    for (const op of dl.querySelectorAll('option')) {
      const v = String(op.getAttribute('value') ?? op.value ?? '').trim();
      const sub = (op.textContent || '').trim();
      if (!v) continue;
      out.push({
        value: v,
        texto: v,
        sub: sub && sub !== v ? sub : '',
        grupo: '',
        disabled: op.disabled,
        selected: false
      });
    }
    return out;
  }

  function montarLibre(inp) {
    if (!inp || inp.tagName !== 'INPUT') return;
    if (inp.dataset.combo === 'no' || inp.dataset.comboListo === '1') return;
    const dlId = inp.getAttribute('list');
    if (!dlId || !inp.parentNode) return;
    inp.dataset.comboListo = '1';
    inp.dataset.comboDatalist = dlId;
    inp.removeAttribute('list');

    if (!inp.id) inp.id = 'combo-inp-' + (++seq);
    const listId = inp.id + '-lista';

    const wrap = document.createElement('div');
    wrap.className = 'combo combo-libre';
    wrap.dataset.comboEnv = '1';
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);

    const flecha = document.createElement('button');
    flecha.type = 'button';
    flecha.className = 'combo-libre-flecha';
    flecha.tabIndex = -1;
    flecha.setAttribute('aria-label', 'Ver sugerencias');
    flecha.setAttribute('aria-expanded', 'false');
    flecha.innerHTML = '<span class="combo-flecha" aria-hidden="true"></span>';
    wrap.appendChild(flecha);

    inp.setAttribute('role', 'combobox');
    inp.setAttribute('aria-autocomplete', 'list');
    inp.setAttribute('aria-expanded', 'false');

    const inst = {
      tipo: 'libre',
      el: inp,
      wrap,
      btn: inp,
      flecha,
      dlId,
      listId,
      panel: null,
      busc: null,
      listaEl: null,
      avisoEl: null,
      abierto: false,
      filtro: '',
      visibles: [],
      idxActivo: -1,
      hojaEscuchada: null,
      mo: null,
      refrescar() {
        flecha.disabled = inp.disabled;
        if (inst.abierto) {
          inst.filtro = inp.value;
          pintarLista(inst);
          recolocar(inst);
        }
      },
      abrir() { abrirPanel(inst, ''); },
      cerrar(devolverFoco) { cerrarPanel(inst, devolverFoco); },
      destruir() {
        if (inst.abierto) cerrarPanel(inst, false);
        if (inst.mo) { inst.mo.disconnect(); inst.mo = null; }
        instancias.delete(inp);
      }
    };
    instancias.set(inp, inst);

    const dl = document.getElementById(dlId);
    if (dl) {
      inst.mo = new MutationObserver(() => inst.refrescar());
      inst.mo.observe(dl, { childList: true, subtree: true, attributes: true });
    }

    flecha.addEventListener('mousedown', e => e.preventDefault());
    flecha.addEventListener('click', () => {
      if (inp.disabled) return;
      if (inst.abierto) inst.cerrar(true);
      else { inst.filtro = inp.value; inst.abrir(); inp.focus(); }
    });

    inp.addEventListener('input', () => {
      inst.filtro = inp.value;
      inst.idxActivo = -1;
      if (!inst.abierto) abrirPanel(inst, '');
      else { pintarLista(inst); recolocar(inst); }
    });

    inp.addEventListener('focus', () => {
      if (!inp.disabled && !esTactil() && leerOpcionesDatalist(dlId).length) {
        inst.filtro = inp.value;
        abrirPanel(inst, '');
      }
    });

    inp.addEventListener('keydown', e => {
      if (inp.disabled) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!inst.abierto) {
          inst.filtro = inp.value;
          abrirPanel(inst, '');
        } else {
          moverActivo(inst, e.key === 'ArrowDown' ? 1 : -1);
        }
        return;
      }
      if (e.key === 'Home' && inst.abierto && !inp.value) { e.preventDefault(); moverExtremo(inst, false); return; }
      if (e.key === 'End' && inst.abierto && !inp.value) { e.preventDefault(); moverExtremo(inst, true); return; }
      if (e.key === 'Enter' && inst.abierto && inst.idxActivo >= 0) {
        e.preventDefault();
        elegirActivo(inst);
        return;
      }
      if (e.key === 'Tab' && inst.abierto) {
        inst.cerrar(false);
      }
    });
  }

  /* ---------- Panel compartido ---------- */
  function abrirPanel(inst, conLetra) {
    if (activo && activo !== inst) cerrarPanel(activo, false);
    if (inst.abierto) return;

    const host = anfitrionDe(inst.wrap);
    const esSelect = inst.tipo === 'select';
    const multiple = esSelect && inst.el.multiple;
    const opsTotales = esSelect ? leerOpcionesSelect(inst.el) : leerOpcionesDatalist(inst.dlId);

    const panel = document.createElement('div');
    panel.className = 'combo-panel';
    panel.dataset.comboPanel = '1';

    let busc = null;
    if (esSelect) {
      const bw = document.createElement('div');
      bw.className = 'combo-busc-wrap';
      busc = document.createElement('input');
      busc.type = 'search';
      busc.className = 'combo-busc';
      busc.dataset.noCambio = '1';
      busc.autocomplete = 'off';
      busc.spellcheck = false;
      busc.placeholder = 'Buscar…';
      busc.setAttribute('aria-label', 'Buscar en ' + textoEtiqueta(inst.el, inst.btn));
      busc.setAttribute('role', 'combobox');
      busc.setAttribute('aria-autocomplete', 'list');
      busc.setAttribute('aria-expanded', 'true');
      busc.setAttribute('aria-controls', inst.listId);
      if (conLetra) busc.value = conLetra;
      bw.appendChild(busc);
      panel.appendChild(bw);
    }

    const listaEl = document.createElement('div');
    listaEl.className = 'combo-lista';
    listaEl.id = inst.listId;
    listaEl.setAttribute('role', 'listbox');
    listaEl.setAttribute('aria-label', textoEtiqueta(inst.el, inst.btn));
    if (multiple) listaEl.setAttribute('aria-multiselectable', 'true');
    panel.appendChild(listaEl);

    let avisoEl = null;
    if (multiple) {
      const pie = document.createElement('div');
      pie.className = 'combo-pie';
      const minUno = Number(inst.el.dataset.min) >= 1;
      const btns = document.createElement('div');
      btns.className = 'combo-pie-btns';
      const bTodas = document.createElement('button');
      bTodas.type = 'button';
      bTodas.className = 'btn small ghost';
      bTodas.textContent = 'Todas';
      bTodas.addEventListener('click', () => seleccionarTodas(inst, true));
      btns.appendChild(bTodas);
      if (!minUno) {
        const bNing = document.createElement('button');
        bNing.type = 'button';
        bNing.className = 'btn small ghost';
        bNing.textContent = 'Ninguna';
        bNing.addEventListener('click', () => seleccionarTodas(inst, false));
        btns.appendChild(bNing);
      }
      pie.appendChild(btns);
      avisoEl = document.createElement('p');
      avisoEl.className = 'combo-pie-aviso';
      avisoEl.setAttribute('role', 'status');
      avisoEl.hidden = true;
      pie.appendChild(avisoEl);
      panel.appendChild(pie);
    }

    host.appendChild(panel);

    inst.panel = panel;
    inst.busc = busc;
    inst.listaEl = listaEl;
    inst.avisoEl = avisoEl;
    inst.abierto = true;
    inst.filtro = esSelect ? (conLetra || '') : inst.el.value;
    activo = inst;

    inst.btn.setAttribute('aria-expanded', 'true');
    inst.btn.setAttribute('aria-controls', inst.listId);
    if (inst.flecha) inst.flecha.setAttribute('aria-expanded', 'true');

    pintarLista(inst);
    recolocar(inst);

    // Recolocar si la hoja anima al entrar (H3)
    const hoja = inst.wrap.closest('.sheet, .backdrop');
    if (hoja) {
      const alFin = () => { if (inst.abierto) recolocar(inst); };
      hoja.addEventListener('transitionend', alFin);
      hoja.addEventListener('animationend', alFin);
      inst.hojaEscuchada = { el: hoja, fn: alFin };
    }

    if (busc) {
      busc.addEventListener('input', () => {
        inst.filtro = busc.value;
        inst.idxActivo = -1;
        pintarLista(inst);
        recolocar(inst);
      });
      busc.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); moverActivo(inst, 1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); moverActivo(inst, -1); return; }
        if (e.key === 'Home' && !busc.value) { e.preventDefault(); moverExtremo(inst, false); return; }
        if (e.key === 'End' && !busc.value) { e.preventDefault(); moverExtremo(inst, true); return; }
        if (e.key === 'Enter') { e.preventDefault(); elegirActivo(inst); return; }
        if (e.key === 'Tab') { inst.cerrar(false); }
      });

      // Foco en buscador: con > 8 opciones en escritorio, o si se abrió escribiendo una letra. Nunca auto-foco en táctil (pointer: coarse).
      if (conLetra || (!esTactil() && opsTotales.length > 8)) {
        focusOrig.call(busc, { preventScroll: true });
        if (conLetra) busc.setSelectionRange(busc.value.length, busc.value.length);
      }
    }

    listaEl.addEventListener('mousedown', e => {
      // Evita que hacer clic en la lista quite el foco del buscador/input antes de procesar el click
      e.preventDefault();
    });
    listaEl.addEventListener('click', e => {
      const opEl = e.target.closest('[data-combo-idx]');
      if (!opEl || opEl.getAttribute('aria-disabled') === 'true') return;
      const idx = Number(opEl.dataset.comboIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < inst.visibles.length) {
        inst.idxActivo = idx;
        elegirActivo(inst);
      }
    });
  }

  function pintarLista(inst) {
    if (!inst.listaEl) return;
    const q = norm(inst.filtro);
    const esSelect = inst.tipo === 'select';
    const multiple = esSelect && inst.el.multiple;
    const ops = esSelect ? leerOpcionesSelect(inst.el) : leerOpcionesDatalist(inst.dlId);

    const filtradas = q
      ? ops.filter(o => norm(o.texto + ' ' + (o.sub || '') + ' ' + (o.grupo || '')).includes(q))
      : ops.slice();

    // En modo libre, si lo escrito no coincide exacto con una opción, primera fila «Usar "texto"»
    const escrito = !esSelect ? String(inst.el.value || '').trim() : '';
    const visibles = [];
    if (!esSelect && escrito && !ops.some(o => norm(o.texto) === norm(escrito))) {
      visibles.push({
        value: escrito,
        texto: `Usar "${escrito}"`,
        libre: true,
        valorReal: escrito,
        grupo: '',
        disabled: false,
        selected: false
      });
    }
    filtradas.forEach(o => visibles.push(o));
    inst.visibles = visibles;

    // Determinar índice activo inicial
    if (!visibles.length) {
      inst.idxActivo = -1;
    } else if (inst.idxActivo < 0 || inst.idxActivo >= visibles.length || visibles[inst.idxActivo].disabled) {
      const selIdx = esSelect ? visibles.findIndex(o => o.selected && !o.disabled) : -1;
      inst.idxActivo = selIdx >= 0 ? selIdx : visibles.findIndex(o => !o.disabled);
    }

    if (!visibles.length) {
      const txt = inst.filtro.trim();
      inst.listaEl.innerHTML = `<div class="combo-vacio" role="status">${txt ? `Nada coincide con "${esH(txt)}"` : 'No hay opciones disponibles.'}</div>`;
      actualizarDescendant(inst);
      return;
    }

    let ultGrupo = null;
    const partes = [];
    visibles.forEach((o, i) => {
      if (o.grupo && o.grupo !== ultGrupo) {
        ultGrupo = o.grupo;
        partes.push(`<div class="combo-grp" role="presentation">${esH(o.grupo)}</div>`);
      }
      const oid = `${inst.listId}-op-${i}`;
      const sel = esSelect ? !!o.selected : (!o.libre && norm(o.value) === norm(inst.el.value));
      const act = i === inst.idxActivo;
      const chkHtml = multiple
        ? `<span class="combo-chk" aria-hidden="true">${sel ? ico('check') : ''}</span>`
        : '';
      const marcaHtml = !multiple && sel
        ? `<span class="combo-marca" aria-hidden="true">${ico('check')}</span>`
        : '';
      partes.push(
        `<div role="option" class="combo-op${act ? ' activo' : ''}" id="${esH(oid)}" data-combo-idx="${i}" aria-selected="${sel}"${o.disabled ? ' aria-disabled="true"' : ''}>` +
        chkHtml +
        `<span class="combo-op-txt"><span>${esH(o.texto)}</span>${o.sub ? `<span class="combo-op-sub">${esH(o.sub)}</span>` : ''}</span>` +
        marcaHtml +
        `</div>`
      );
    });
    inst.listaEl.innerHTML = partes.join('');
    actualizarDescendant(inst);
  }

  function actualizarDescendant(inst) {
    const target = inst.busc || inst.btn;
    if (!target) return;
    if (inst.idxActivo >= 0 && inst.idxActivo < inst.visibles.length) {
      const oid = `${inst.listId}-op-${inst.idxActivo}`;
      target.setAttribute('aria-activedescendant', oid);
      const opEl = document.getElementById(oid);
      if (opEl && opEl.scrollIntoView) {
        try { opEl.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }
    } else {
      target.removeAttribute('aria-activedescendant');
    }
  }

  function moverActivo(inst, delta) {
    const n = inst.visibles.length;
    if (!n) return;
    let i = inst.idxActivo;
    for (let pasos = 0; pasos < n; pasos++) {
      i = (i + delta + n) % n;
      if (!inst.visibles[i].disabled) {
        inst.idxActivo = i;
        marcarActivoDom(inst);
        return;
      }
    }
  }

  function moverExtremo(inst, alFinal) {
    const n = inst.visibles.length;
    if (!n) return;
    if (alFinal) {
      for (let i = n - 1; i >= 0; i--) {
        if (!inst.visibles[i].disabled) { inst.idxActivo = i; marcarActivoDom(inst); return; }
      }
    } else {
      for (let i = 0; i < n; i++) {
        if (!inst.visibles[i].disabled) { inst.idxActivo = i; marcarActivoDom(inst); return; }
      }
    }
  }

  function marcarActivoDom(inst) {
    if (!inst.listaEl) return;
    inst.listaEl.querySelectorAll('.combo-op.activo').forEach(x => x.classList.remove('activo'));
    const el = inst.listaEl.querySelector(`[data-combo-idx="${inst.idxActivo}"]`);
    if (el) el.classList.add('activo');
    actualizarDescendant(inst);
  }

  function mostrarAvisoMin(inst, msg) {
    if (inst.avisoEl) {
      inst.avisoEl.textContent = msg;
      inst.avisoEl.hidden = false;
    }
    if (window.App && typeof window.App.toast === 'function') window.App.toast(msg);
    inst.el.dispatchEvent(new CustomEvent('combo:minimo', { bubbles: true, detail: { mensaje: msg } }));
  }

  function ocultarAvisoMin(inst) {
    if (inst.avisoEl) {
      inst.avisoEl.textContent = '';
      inst.avisoEl.hidden = true;
    }
  }

  function seleccionarTodas(inst, marcar) {
    const sel = inst.el;
    if (!sel.multiple) return;
    let cambio = false;
    for (const op of sel.options) {
      if (op.disabled) continue;
      if (op.selected !== marcar) {
        op.selected = marcar;
        cambio = true;
      }
    }
    ocultarAvisoMin(inst);
    if (cambio) {
      inst.refrescar();
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function elegirActivo(inst) {
    if (inst.idxActivo < 0 || inst.idxActivo >= inst.visibles.length) return;
    const item = inst.visibles[inst.idxActivo];
    if (!item || item.disabled) return;

    if (inst.tipo === 'libre') {
      const nuevoVal = item.libre ? item.valorReal : item.value;
      const cambio = inst.el.value !== nuevoVal;
      inst.el.value = nuevoVal;
      cerrarPanel(inst, true);
      if (cambio) {
        inst.el.dispatchEvent(new Event('input', { bubbles: true }));
        inst.el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }

    const sel = inst.el;
    if (sel.multiple) {
      const op = item.el;
      if (!op) return;
      const minUno = Number(sel.dataset.min) >= 1;
      const marcadas = [...sel.options].filter(o => !o.disabled && o.selected);
      if (op.selected && minUno && marcadas.length <= 1) {
        mostrarAvisoMin(inst, sel.dataset.minMsg || 'Deja al menos una.');
        return;
      }
      op.selected = !op.selected;
      ocultarAvisoMin(inst);
      inst.refrescar();
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    // Select único
    const prev = descVal ? descVal.get.call(sel) : sel.value;
    const cambio = prev !== item.value || (item.el && !item.el.selected);
    if (item.el) item.el.selected = true;
    else if (descVal) descVal.set.call(sel, item.value);
    else sel.value = item.value;
    cerrarPanel(inst, true);
    inst.refrescar();
    if (cambio) {
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function cerrarPanel(inst, devolverFoco) {
    if (!inst || !inst.abierto) return;
    inst.abierto = false;
    if (activo === inst) activo = null;

    if (inst.hojaEscuchada) {
      inst.hojaEscuchada.el.removeEventListener('transitionend', inst.hojaEscuchada.fn);
      inst.hojaEscuchada.el.removeEventListener('animationend', inst.hojaEscuchada.fn);
      inst.hojaEscuchada = null;
    }
    if (inst.panel && inst.panel.parentNode) inst.panel.remove();
    inst.panel = null;
    inst.busc = null;
    inst.listaEl = null;
    inst.avisoEl = null;
    inst.filtro = '';
    inst.idxActivo = -1;

    inst.btn.setAttribute('aria-expanded', 'false');
    inst.btn.removeAttribute('aria-controls');
    inst.btn.removeAttribute('aria-activedescendant');
    if (inst.flecha) inst.flecha.setAttribute('aria-expanded', 'false');

    if (devolverFoco && inst.btn && inst.btn.isConnected && !inst.btn.disabled) {
      try { focusOrig.call(inst.btn, { preventScroll: true }); } catch (e) {}
    }
  }

  function recolocar(inst) {
    if (!inst || !inst.abierto || !inst.panel) return;
    if (!inst.wrap.isConnected || inst.btn.offsetParent === null) {
      cerrarPanel(inst, false);
      return;
    }
    const vv = rectViewport();
    const r = inst.btn.getBoundingClientRect();
    const margen = 8;
    const ancho = Math.min(Math.max(160, vv.width - margen * 2), Math.max(r.width, 220));
    let izq = r.left;
    if (izq + ancho > vv.right - margen) izq = vv.right - margen - ancho;
    if (izq < vv.left + margen) izq = vv.left + margen;

    const espAbajo = Math.max(0, vv.bottom - r.bottom - margen - 4);
    const espArriba = Math.max(0, r.top - vv.top - margen - 4);
    const topeVh = Math.max(120, Math.round(vv.height * 0.5));

    // Preferir abajo si caben al menos 180px o hay más espacio abajo que arriba
    const abrirArriba = espAbajo < Math.min(200, topeVh) && espArriba > espAbajo;
    const maxH = Math.max(96, Math.min(topeVh, abrirArriba ? espArriba : espAbajo, vv.height - margen * 2));

    const p = inst.panel;
    p.style.width = Math.round(ancho) + 'px';
    p.style.left = Math.round(izq) + 'px';
    p.style.maxHeight = Math.round(maxH) + 'px';
    p.classList.toggle('arriba', abrirArriba);

    // Medir alto real después de aplicar ancho y maxHeight
    const altoReal = Math.min(maxH, p.scrollHeight || maxH);
    let topPos;
    if (abrirArriba) {
      topPos = Math.max(vv.top + margen, r.top - altoReal - 4);
    } else {
      topPos = Math.min(vv.bottom - margen - altoReal, r.bottom + 4);
      if (topPos < vv.top + margen) topPos = vv.top + margen;
    }
    p.style.top = Math.round(topPos) + 'px';
  }

  /* ---------- Eventos globales ---------- */
  document.addEventListener('pointerdown', e => {
    if (!activo) return;
    if (activo.wrap.contains(e.target) || (activo.panel && activo.panel.contains(e.target))) return;
    cerrarPanel(activo, false);
  }, true);

  document.addEventListener('keydown', e => {
    if (!activo) return;
    if (e.key === 'Escape' && !document.querySelector('.cam, .visor')) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      cerrarPanel(activo, true);
    }
  }, true);

  const alMover = () => { if (activo) recolocar(activo); };
  window.addEventListener('resize', alMover, { passive: true });
  window.addEventListener('scroll', alMover, { capture: true, passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', alMover, { passive: true });
    window.visualViewport.addEventListener('scroll', alMover, { passive: true });
  }

  /* ---------- Escaneo y MutationObserver automático ---------- */
  function mejorarNodo(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    if (raiz.matches) {
      if (raiz.matches('select:not([data-combo="no"]):not([data-combo-listo])')) montarSelect(raiz);
      else if (raiz.matches('input[list]:not([data-combo="no"]):not([data-combo-listo])')) montarLibre(raiz);
    }
    if (raiz.querySelectorAll) {
      raiz.querySelectorAll('select:not([data-combo="no"]):not([data-combo-listo])').forEach(montarSelect);
      raiz.querySelectorAll('input[list]:not([data-combo="no"]):not([data-combo-listo])').forEach(montarLibre);
    }
  }

  function limpiarNodo(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    const revisar = el => {
      const inst = instancias.get(el);
      if (inst && !el.isConnected) inst.destruir();
    };
    revisar(raiz);
    if (raiz.querySelectorAll) raiz.querySelectorAll('[data-combo-listo]').forEach(revisar);
  }

  function iniciar() {
    mejorarNodo(document.body);
    const obs = new MutationObserver(ms => {
      for (const m of ms) {
        m.addedNodes.forEach(n => { if (n.nodeType === 1) mejorarNodo(n); });
        m.removedNodes.forEach(n => { if (n.nodeType === 1) limpiarNodo(n); });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();

  window.Combo = Object.freeze({
    controlVisible(el) {
      if (!el) return el;
      const inst = instancias.get(el);
      return inst ? inst.btn : el;
    },
    refrescar(el) {
      if (!el) return;
      const inst = instancias.get(el);
      if (inst) inst.refrescar();
    },
    cerrar() {
      if (activo) cerrarPanel(activo, false);
    },
    abierto() {
      return !!activo;
    }
  });
})();
