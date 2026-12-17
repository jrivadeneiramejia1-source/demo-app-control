/* cuadre.js — Herramienta interna «Cuadre»: revisa la coherencia de datos y cálculos en Inventario, Vehículos y Equipos.
   Funciones puras (sin tocar el DOM) para probar con datos inventados:
     Cuadre.revisarInventario(datos, opts)
     Cuadre.revisarVehiculos(datos, opts)
     Cuadre.revisarEquipos(datos, opts)
     Cuadre.revisar(modulo, datos, opts)
   Ayudas de pantalla (tarjeta en Consultar, línea en Resumen y detalle agrupado en #shDetalle con Excel):
     Cuadre.tarjetaHtml(res, opts), Cuadre.lineaResumenHtml(res, opts), Cuadre.abrirDetalle(res, opts)
   Solo avisa: nunca cambia ni corrige datos guardados. Expone window.Cuadre (congelado). */
(function () {
  'use strict';

  const A = () => (typeof window !== 'undefined' ? window.App : null);
  const esH = v => (A() ? A().esH(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const ico = n => (typeof window !== 'undefined' && window.ico ? window.ico(n) : '');

  const BODEGAS = (typeof window !== 'undefined' && window.DEMO && Array.isArray(window.DEMO.BODEGAS))
    ? window.DEMO.BODEGAS : ['Riohacha', 'Guamal', 'Bogotá'];
  const SEDES = (typeof window !== 'undefined' && window.DEMO && Array.isArray(window.DEMO.SEDES))
    ? window.DEMO.SEDES : ['Bogotá', 'Riohacha', 'Guamal'];

  const GRAV_ORD = { alta: 0, media: 1, baja: 2 };
  const GRAV_TXT = { alta: 'Alta', media: 'Media', baja: 'Baja' };
  const GRAV_CLASE = { alta: 's-peligro', media: 's-org', baja: 's-pend' };
  const GRAV_TONO = { alta: 'peligro', media: 'org', baja: 'pend' };

  const ahoraMsReloj = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

  function comoLista(x) {
    if (Array.isArray(x)) return x.filter(v => v && typeof v === 'object');
    if (x && typeof x === 'object') {
      return Object.entries(x).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => (v.id ? v : Object.assign({ id }, v)));
    }
    return [];
  }

  const entero = v => Math.round(Number(v) || 0);
  const numEstricto = v => {
    if (v === '' || v === null || v === undefined || typeof v === 'boolean') return NaN;
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  };
  const norm = v => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const fmtNum = n => Math.round(Number(n) || 0).toLocaleString('es-CO');
  const fmtDec = n => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const pl = (n, u, p) => `${fmtNum(n)} ${n === 1 ? u : p}`;

  function msFecha(f) {
    if (f instanceof Date) return Number.isFinite(f.getTime()) ? f.getTime() : NaN;
    const s = String(f == null ? '' : f).trim();
    if (!s) return NaN;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) {
      const y = +m[1], mo = +m[2], d = +m[3];
      const dt = new Date(Date.UTC(y, mo - 1, d, 12, 0, 0));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return NaN;
      return dt.getTime();
    }
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : NaN;
  }

  function diaCol(f) {
    const s = String(f == null ? '' : f).trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Number.isFinite(msFecha(s)) ? s : '';
    const t = Date.parse(s);
    if (!Number.isFinite(t)) return '';
    return new Date(t - 5 * 3600000).toISOString().slice(0, 10);
  }

  function fmtFecha(f) {
    const d = diaCol(f);
    if (!d) return '';
    if (A() && typeof A().fechaCorta === 'function') return A().fechaCorta(d);
    return d;
  }

  function formatearHora(fecha) {
    const dt = fecha instanceof Date ? fecha : new Date(fecha || Date.now());
    if (!Number.isFinite(dt.getTime())) return '';
    // Hora de Colombia (UTC-5) para mantener coherencia en cualquier equipo o prueba.
    const col = new Date(dt.getTime() - 5 * 3600000);
    let h = col.getUTCHours();
    const min = String(col.getUTCMinutes()).padStart(2, '0');
    const suf = h >= 12 ? 'p. m.' : 'a. m.';
    h = h % 12 || 12;
    return `${h}:${min} ${suf}`;
  }

  function formatearDuracion(ms) {
    const seg = Math.max(0, Number(ms) || 0) / 1000;
    return seg.toFixed(2).replace('.', ',') + ' s';
  }

  const bodegaDeArt = a => (a && BODEGAS.includes(a.bodega) ? a.bodega : 'Riohacha');
  const sedeDeDoc = x => (x && SEDES.includes(x.sede) ? x.sede : 'Bogotá');
  const numActa = h => 'AC-' + String((h && h.numero) || 0).padStart(4, '0');

  function ordenarProblemas(lista) {
    return lista.sort((a, b) =>
      (GRAV_ORD[a.gravedad] ?? 9) - (GRAV_ORD[b.gravedad] ?? 9)
      || String(a.tipoTitulo || a.tipo).localeCompare(String(b.tipoTitulo || b.tipo), 'es')
      || String(a.titulo || '').localeCompare(String(b.titulo || ''), 'es')
    );
  }

  /* ==========================================================================
     1. INVENTARIO
     ========================================================================== */
  function revisarInventario(datos, opts) {
    const t0 = ahoraMsReloj();
    const o = opts || {};
    const d = datos || {};
    const arts = comoLista(d.articulos);
    const movs = comoLista(d.movimientos);
    const compras = comoLista(d.compras);
    const solicitudes = comoLista(d.solicitudes);
    const esCantLineaValida = v => {
      const n = numEstricto(v);
      return Number.isInteger(n) && n >= 1 && n <= 99999;
    };
    const detalleCantInvalida = (malas, etiqueta) => {
      const fmtVal = v => (v === undefined || v === null || v === '' ? 'vacía' : v);
      if (malas.length === 1) {
        const x = malas[0];
        return `${x.linea ? `Línea ${x.linea}` : etiqueta}${x.nombre ? ` (${x.nombre})` : ''} tiene cantidad inválida (${fmtVal(x.valor)}). Debe ser un entero entre 1 y 99.999.`;
      }
      const x0 = malas[0];
      return `${pl(malas.length, 'línea', 'líneas')} con cantidad inválida (ej. línea ${x0.linea}: ${fmtVal(x0.valor)}). Debe ser un entero entre 1 y 99.999.`;
    };

    const bodFiltro = BODEGAS.includes(o.bodega) ? o.bodega : '';
    const bodsLista = Array.isArray(o.bodegas) && o.bodegas.length ? o.bodegas.filter(b => BODEGAS.includes(b)) : null;
    const enBod = b => {
      if (bodFiltro) return b === bodFiltro;
      if (bodsLista) return bodsLista.includes(b);
      return true;
    };

    const artMap = new Map();
    for (let i = 0; i < arts.length; i++) {
      const a = arts[i];
      if (a.id) artMap.set(a.id, a);
    }

    const bodegaDeMov = m => {
      if (BODEGAS.includes(m.bodega)) return m.bodega;
      const a = m.articuloId ? artMap.get(m.articuloId) : null;
      return a ? bodegaDeArt(a) : '';
    };

    // Un solo recorrido sobre todos los movimientos para indexar por artículo, compra y traslado.
    const movsPorArt = new Map();
    const comprasConEntrada = new Set();
    const trasPorId = new Map();
    const trasSinId = [];
    const problemas = [];
    let movsRevisados = 0;

    for (let i = 0; i < movs.length; i++) {
      const m = movs[i];
      const bodM = bodegaDeMov(m);
      const enAlcanceM = enBod(bodM);
      if (enAlcanceM) movsRevisados++;

      const art = m.articuloId ? artMap.get(m.articuloId) : null;
      const ms = msFecha(m.fecha);
      const fechaOk = Number.isFinite(ms);
      const cantRaw = numEstricto(m.cantidad);
      const esPrecio = m.tipo === 'ajuste' && m.motivo === 'precio';
      let cantOk;
      if (m.tipo === 'entrada' || m.tipo === 'salida') {
        cantOk = Number.isFinite(cantRaw) && cantRaw > 0;
      } else if (m.tipo === 'ajuste') {
        cantOk = esPrecio ? Number.isFinite(cantRaw) : (Number.isFinite(cantRaw) && cantRaw !== 0);
      } else {
        cantOk = Number.isFinite(cantRaw) && cantRaw > 0;
      }

      // Agrupar movimientos por artículo (si existe) para saldo y saldo negativo
      if (art) {
        let arr = movsPorArt.get(art.id);
        if (!arr) { arr = []; movsPorArt.set(art.id, arr); }
        arr.push({ m, ms: fechaOk ? ms : 0, idx: i, cantRaw, cantOk });
      }

      // Compras que tienen entrada registrada en bodega
      if (m.compraId && (m.tipo === 'entrada' || m.motivo === 'compra')) {
        comprasConEntrada.add(m.compraId);
      }

      // Traslados (se indexan todos, sin filtrar por bodega, para no romper parejas entre bodegas)
      if (m.motivo === 'traslado') {
        if (m.trasladoId) {
          let g = trasPorId.get(m.trasladoId);
          if (!g) { g = []; trasPorId.set(m.trasladoId, g); }
          g.push(m);
        } else {
          trasSinId.push(m);
        }
      }

      if (!enAlcanceM) continue;

      const nomArt = m.articulo || (art && art.nombre) || m.articuloId || 'Sin artículo';

      // Regla 5a: movimiento de artículo que ya no existe
      if (!m.articuloId || !art) {
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-mov-sin-articulo',
          tipoTitulo: 'Movimiento de artículo que no existe',
          gravedad: 'media',
          titulo: `${nomArt}${bodM ? ' · ' + bodM : ''}`,
          detalle: `El movimiento ${m.id || '(sin ID)'} apunta a un artículo que ya no está en bodega (${m.articuloId || 'sin ID'}).`,
          id: m.id || '',
          sede: bodM,
          fecha: diaCol(m.fecha),
          abrir: m.compraId ? { tipo: 'compra', id: m.compraId } : null
        });
      }

      // Regla 5b: cantidad 0 o negativa (excepto ajuste de precio con 0 y ajustes negativos por conteo)
      if (!cantOk) {
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-mov-cantidad',
          tipoTitulo: 'Movimiento con cantidad 0 o negativa',
          gravedad: 'alta',
          titulo: `${nomArt}${bodM ? ' · ' + bodM : ''}`,
          detalle: `Tiene cantidad ${m.cantidad == null || m.cantidad === '' ? 'vacía' : m.cantidad} en un movimiento de ${m.tipo || 'tipo desconocido'} (${fmtFecha(m.fecha) || 'sin fecha'}).`,
          id: m.id || (art ? art.id : ''),
          sede: bodM,
          fecha: diaCol(m.fecha),
          abrir: art ? { tipo: 'articulo', id: art.id } : null
        });
      }

      // Regla 5c: movimiento sin fecha válida
      if (!fechaOk) {
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-mov-sin-fecha',
          tipoTitulo: 'Movimiento sin fecha',
          gravedad: 'media',
          titulo: `${nomArt}${bodM ? ' · ' + bodM : ''}`,
          detalle: `El movimiento ${m.id || '(sin ID)'} (${m.motivo || m.tipo || 'movimiento'}) no tiene una fecha válida.`,
          id: m.id || (art ? art.id : ''),
          sede: bodM,
          fecha: '',
          abrir: art ? { tipo: 'articulo', id: art.id } : null
        });
      }

      // Regla 6: movimiento sin valor ni costo para calcularlo
      if (!esPrecio && cantOk && Math.abs(entero(cantRaw)) > 0) {
        const valN = numEstricto(m.valor);
        const cuN = numEstricto(m.costoUnit);
        const artCosto = art ? numEstricto(art.costo) : NaN;
        const tieneValor = (Number.isFinite(valN) && valN > 0)
          || (Number.isFinite(cuN) && cuN > 0)
          || (Number.isFinite(artCosto) && artCosto > 0);
        if (!tieneValor) {
          problemas.push({
            modulo: 'inventario',
            tipo: 'inv-mov-sin-valor',
            tipoTitulo: 'Movimiento sin valor ni costo',
            gravedad: 'baja',
            titulo: `${nomArt}${bodM ? ' · ' + bodM : ''}`,
            detalle: `No tiene valor ni costo unitario para sumar en pesos (${Math.abs(entero(cantRaw))} ${art ? art.unidad || 'u.' : 'u.'}${fechaOk ? ', ' + fmtFecha(m.fecha) : ''}).`,
            id: m.id || (art ? art.id : ''),
            sede: bodM,
            fecha: diaCol(m.fecha),
            abrir: art ? { tipo: 'articulo', id: art.id } : null
          });
        }
      }
    }

    // Reglas 1 y 2: saldo de la historia vs cantidad actual + saldo negativo en algún momento
    let artsRevisados = 0;
    const ordTipo = t => (t === 'entrada' ? 0 : t === 'ajuste' ? 1 : 2);
    for (let i = 0; i < arts.length; i++) {
      const a = arts[i];
      const bodA = bodegaDeArt(a);
      if (!enBod(bodA)) continue;
      artsRevisados++;

      const lista = movsPorArt.get(a.id) || [];
      if (lista.length > 1) {
        lista.sort((x, y) => (x.ms - y.ms) || (ordTipo(x.m.tipo) - ordTipo(y.m.tipo)) || (x.idx - y.idx));
      }

      let saldo = 0;
      let minSaldo = 0;
      let primeroNeg = null;
      for (let j = 0; j < lista.length; j++) {
        const item = lista[j];
        if (!item.cantOk) continue;
        const c = entero(item.cantRaw);
        const delta = item.m.tipo === 'entrada' ? Math.abs(c) : item.m.tipo === 'salida' ? -Math.abs(c) : c;
        saldo += delta;
        if (saldo < 0) {
          if (!primeroNeg) primeroNeg = { fecha: item.m.fecha, saldo };
          if (saldo < minSaldo) minSaldo = saldo;
        }
      }

      const cantApp = entero(a.cantidad);
      if (cantApp !== saldo) {
        const diff = saldo - cantApp;
        const diffTxt = diff > 0 ? `+${diff}` : `−${Math.abs(diff)}`;
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-saldo-descuadrado',
          tipoTitulo: 'Cantidad distinta a la historia',
          gravedad: 'alta',
          titulo: `${a.nombre || a.id} · ${bodA}`,
          detalle: `La app dice ${cantApp}, la historia da ${saldo} (diferencia ${diffTxt}).`,
          id: a.id,
          sede: bodA,
          fecha: '',
          abrir: { tipo: 'historia-articulo', id: a.id, nombre: a.nombre || '', bodega: bodA }
        });
      }

      if (minSaldo < 0 && primeroNeg) {
        const u = a.unidad || 'unidades';
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-saldo-negativo',
          tipoTitulo: 'Saldo negativo en la historia',
          gravedad: 'alta',
          titulo: `${a.nombre || a.id} · ${bodA}`,
          detalle: `${primeroNeg.fecha ? 'El ' + fmtFecha(primeroNeg.fecha) + ' ' : ''}el saldo quedó en −${Math.abs(primeroNeg.saldo)} ${u} (salió más de lo que había${minSaldo < primeroNeg.saldo ? `; mínimo −${Math.abs(minSaldo)}` : ''}).`,
          id: a.id,
          sede: bodA,
          fecha: diaCol(primeroNeg.fecha),
          abrir: { tipo: 'historia-articulo', id: a.id, nombre: a.nombre || '', bodega: bodA }
        });
      }
    }

    // Regla 3: traslados sin pareja o con distinta cantidad
    trasPorId.forEach((lista, tid) => {
      const tocaAlcance = lista.some(m => enBod(bodegaDeMov(m)) || (BODEGAS.includes(m.bodegaOtra) && enBod(m.bodegaOtra)));
      if (!tocaAlcance) return;
      const sals = [];
      const ents = [];
      let sumS = 0;
      let sumE = 0;
      for (let i = 0; i < lista.length; i++) {
        const m = lista[i];
        const c = Math.abs(entero(m.cantidad));
        if (m.tipo === 'salida') { sals.push(m); sumS += c; }
        else if (m.tipo === 'entrada') { ents.push(m); sumE += c; }
      }
      if (sals.length > 0 && ents.length === 0) {
        const m = sals[0];
        const bod = bodegaDeMov(m);
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-traslado-sin-pareja',
          tipoTitulo: 'Traslado sin su pareja',
          gravedad: 'alta',
          titulo: `${m.articulo || m.articuloId || tid} (${bod || 'origen'} → ${m.bodegaOtra || 'destino'})`,
          detalle: `Salida por traslado de ${sumS} u. en ${bod || 'origen'} sin la entrada en ${m.bodegaOtra || 'la otra bodega'}.`,
          id: m.id || tid,
          sede: bod || m.bodegaOtra || '',
          fecha: diaCol(m.fecha),
          abrir: m.articuloId && artMap.has(m.articuloId) ? { tipo: 'articulo', id: m.articuloId } : null
        });
      } else if (ents.length > 0 && sals.length === 0) {
        const m = ents[0];
        const bod = bodegaDeMov(m);
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-traslado-sin-pareja',
          tipoTitulo: 'Traslado sin su pareja',
          gravedad: 'alta',
          titulo: `${m.articulo || m.articuloId || tid} (${m.bodegaOtra || 'origen'} → ${bod || 'destino'})`,
          detalle: `Entrada por traslado de ${sumE} u. en ${bod || 'destino'} sin la salida en ${m.bodegaOtra || 'la otra bodega'}.`,
          id: m.id || tid,
          sede: bod || m.bodegaOtra || '',
          fecha: diaCol(m.fecha),
          abrir: m.articuloId && artMap.has(m.articuloId) ? { tipo: 'articulo', id: m.articuloId } : null
        });
      } else if (sals.length > 0 && ents.length > 0 && sumS !== sumE) {
        const ms0 = sals[0], me0 = ents[0];
        const bodS = bodegaDeMov(ms0), bodE = bodegaDeMov(me0);
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-traslado-sin-pareja',
          tipoTitulo: 'Traslado sin su pareja',
          gravedad: 'alta',
          titulo: `${ms0.articulo || ms0.articuloId || tid} (${bodS || 'origen'} → ${bodE || 'destino'})`,
          detalle: `Cantidades distintas en el traslado: salieron ${sumS} de ${bodS || 'origen'} y entraron ${sumE} en ${bodE || 'destino'}.`,
          id: ms0.id || tid,
          sede: bodS || bodE || '',
          fecha: diaCol(ms0.fecha),
          abrir: ms0.articuloId && artMap.has(ms0.articuloId) ? { tipo: 'articulo', id: ms0.articuloId } : null
        });
      }
    });

    // Traslados sin trasladoId: emparejar por día + artículo + cantidad + par de bodegas
    if (trasSinId.length) {
      const clavePar = (m, inv) => {
        const mia = bodegaDeMov(m), otra = BODEGAS.includes(m.bodegaOtra) ? m.bodegaOtra : '';
        const par = inv ? `${otra}|${mia}` : `${mia}|${otra}`;
        return `${diaCol(m.fecha)}|${norm(m.articulo)}|${Math.abs(entero(m.cantidad))}|${par}`;
      };
      const salMap = new Map();
      const entMap = new Map();
      for (let i = 0; i < trasSinId.length; i++) {
        const m = trasSinId[i];
        if (m.tipo === 'salida') {
          const k = clavePar(m, false);
          let arr = salMap.get(k); if (!arr) { arr = []; salMap.set(k, arr); }
          arr.push(m);
        } else if (m.tipo === 'entrada') {
          const k = clavePar(m, true);
          let arr = entMap.get(k); if (!arr) { arr = []; entMap.set(k, arr); }
          arr.push(m);
        }
      }
      salMap.forEach((sals, k) => {
        const ents = entMap.get(k) || [];
        for (let i = ents.length; i < sals.length; i++) {
          const m = sals[i], bod = bodegaDeMov(m);
          if (!enBod(bod) && !(BODEGAS.includes(m.bodegaOtra) && enBod(m.bodegaOtra))) continue;
          problemas.push({
            modulo: 'inventario',
            tipo: 'inv-traslado-sin-pareja',
            tipoTitulo: 'Traslado sin su pareja',
            gravedad: 'alta',
            titulo: `${m.articulo || m.articuloId} (${bod || 'origen'} → ${m.bodegaOtra || 'destino'})`,
            detalle: `Salida por traslado de ${Math.abs(entero(m.cantidad))} u. sin su entrada correspondiente en ${m.bodegaOtra || 'otra bodega'}.`,
            id: m.id || '',
            sede: bod,
            fecha: diaCol(m.fecha),
            abrir: m.articuloId && artMap.has(m.articuloId) ? { tipo: 'articulo', id: m.articuloId } : null
          });
        }
      });
      entMap.forEach((ents, k) => {
        const sals = salMap.get(k) || [];
        for (let i = sals.length; i < ents.length; i++) {
          const m = ents[i], bod = bodegaDeMov(m);
          if (!enBod(bod) && !(BODEGAS.includes(m.bodegaOtra) && enBod(m.bodegaOtra))) continue;
          problemas.push({
            modulo: 'inventario',
            tipo: 'inv-traslado-sin-pareja',
            tipoTitulo: 'Traslado sin su pareja',
            gravedad: 'alta',
            titulo: `${m.articulo || m.articuloId} (${m.bodegaOtra || 'origen'} → ${bod || 'destino'})`,
            detalle: `Entrada por traslado de ${Math.abs(entero(m.cantidad))} u. sin su salida correspondiente en ${m.bodegaOtra || 'otra bodega'}.`,
            id: m.id || '',
            sede: bod,
            fecha: diaCol(m.fecha),
            abrir: m.articuloId && artMap.has(m.articuloId) ? { tipo: 'articulo', id: m.articuloId } : null
          });
        }
      });
    }

    // Regla 4: compra marcada «recibida» que va a bodega pero sin movimiento de entrada
    let comprasRevisadas = 0;
    for (let i = 0; i < compras.length; i++) {
      const c = compras[i];
      const lineas = Array.isArray(c.lineas) && c.lineas.length
        ? c.lineas.filter(l => l && typeof l === 'object')
        : [{ articuloId: c.articuloId || '', nuevo: false, bodega: '' }];
      const bodsC = [];
      let vaABodega = false;
      for (let j = 0; j < lineas.length; j++) {
        const l = lineas[j];
        const esN = l.nuevo === true && !l.articuloId && BODEGAS.includes(l.bodega);
        if (l.articuloId || esN) vaABodega = true;
        if (BODEGAS.includes(l.bodega)) bodsC.push(l.bodega);
        else if (l.articuloId && artMap.has(l.articuloId)) bodsC.push(bodegaDeArt(artMap.get(l.articuloId)));
      }
      if (!vaABodega && c.articuloId) vaABodega = true;
      const enAlcanceC = !bodsC.length ? enBod('') : bodsC.some(enBod);
      if (enAlcanceC) {
        comprasRevisadas++;
        // Compras largas: los valores de compra se guardan en pesos enteros.
        if (Array.isArray(c.lineas) && c.lineas.length > 5) {
          const total = c.lineas.reduce((suma, linea) => suma + numEstricto(linea?.valor), 0);
          const declarado = numEstricto(c.valorAprox);
          if (!Number.isFinite(total) || !Number.isFinite(declarado) || Math.round(total) !== Math.round(declarado)) {
            const sede = bodsC[0] || '';
            problemas.push({
              modulo: 'inventario',
              tipo: 'inv-compra-total',
              tipoTitulo: 'El total no coincide con la suma de las líneas',
              gravedad: 'alta',
              titulo: `${c.que || c.id}${sede ? ' · ' + sede : ''}`,
              detalle: Number.isFinite(total) && Number.isFinite(declarado)
                ? `Total declarado: $${fmtNum(declarado)}. Suma de las líneas: $${fmtNum(total)}.`
                : 'Hay valores inválidos. Revisa el total declarado y las líneas de la compra.',
              id: c.id || '',
              sede,
              fecha: diaCol(c.fechaPedido || c.fechaCompra),
              abrir: c.id ? { tipo: 'compra', id: c.id } : null
            });
          }
        }
        // Regla 7a: compra con cantidad inválida (entero fuera de 1..99.999)
        const malasC = [];
        if (Array.isArray(c.lineas) && c.lineas.length) {
          for (let j = 0; j < c.lineas.length; j++) {
            const l = c.lineas[j];
            if (!l || typeof l !== 'object' || !esCantLineaValida(l.cantidad)) {
              malasC.push({ linea: j + 1, nombre: (l && l.que) || '', valor: l && typeof l === 'object' ? l.cantidad : l });
            }
          }
        } else if ('cantidad' in c && !esCantLineaValida(c.cantidad)) {
          malasC.push({ linea: 0, nombre: c.que || '', valor: c.cantidad });
        }
        if (malasC.length) {
          const bodTxtC = bodsC[0] || '';
          problemas.push({
            modulo: 'inventario',
            tipo: 'inv-pedido-cantidad',
            tipoTitulo: 'Pedido con cantidad inválida',
            gravedad: 'alta',
            titulo: `${c.que || c.id}${bodTxtC ? ' · ' + bodTxtC : ''}`,
            detalle: detalleCantInvalida(malasC, 'La compra'),
            id: c.id || '',
            sede: bodTxtC,
            fecha: diaCol(c.fechaPedido || c.fechaCompra),
            abrir: c.id ? { tipo: 'compra', id: c.id } : null
          });
        }
      }
      if (!enAlcanceC || c.estado !== 'recibido' || !vaABodega) continue;

      if (!comprasConEntrada.has(c.id)) {
        const bodTxt = bodsC[0] || '';
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-compra-sin-entrada',
          tipoTitulo: 'Compra recibida sin entrada en bodega',
          gravedad: 'alta',
          titulo: `${c.que || c.id}${bodTxt ? ' · ' + bodTxt : ''}`,
          detalle: `Marcada como recibida${c.fechaCompra ? ' el ' + fmtFecha(c.fechaCompra) : ''}, pero no tiene movimiento de entrada en bodega.`,
          id: c.id || '',
          sede: bodTxt,
          fecha: diaCol(c.fechaCompra || c.fechaPedido),
          abrir: c.id ? { tipo: 'compra', id: c.id } : null
        });
      }
    }

    // Regla 7b: pedido de material con cantidad inválida (entero fuera de 1..99.999)
    let solsRevisadas = 0;
    for (let i = 0; i < solicitudes.length; i++) {
      const s = solicitudes[i];
      const bodsS = [];
      if (BODEGAS.includes(s.bodega)) bodsS.push(s.bodega);
      if (BODEGAS.includes(s.bodegaSurte)) bodsS.push(s.bodegaSurte);
      if (Array.isArray(s.lineas)) {
        for (let j = 0; j < s.lineas.length; j++) {
          const l = s.lineas[j];
          if (l && typeof l === 'object') {
            if (BODEGAS.includes(l.bodega)) bodsS.push(l.bodega);
            if (BODEGAS.includes(l.bodegaSurte)) bodsS.push(l.bodegaSurte);
            else if (l.articuloId && artMap.has(l.articuloId)) bodsS.push(bodegaDeArt(artMap.get(l.articuloId)));
          }
        }
      }
      if (Array.isArray(s.entregas)) {
        for (let j = 0; j < s.entregas.length; j++) {
          const e = s.entregas[j];
          if (e && typeof e === 'object' && BODEGAS.includes(e.bodegaSurte)) bodsS.push(e.bodegaSurte);
        }
      }
      if (!bodsS.length && s.articuloId && artMap.has(s.articuloId)) bodsS.push(bodegaDeArt(artMap.get(s.articuloId)));
      const enAlcanceS = !bodsS.length ? enBod('') : bodsS.some(enBod);
      if (!enAlcanceS) continue;
      solsRevisadas++;

      const malasS = [];
      if (Array.isArray(s.lineas) && s.lineas.length) {
        for (let j = 0; j < s.lineas.length; j++) {
          const l = s.lineas[j];
          if (!l || typeof l !== 'object' || !esCantLineaValida(l.cantidad)) {
            malasS.push({ linea: j + 1, nombre: (l && l.articulo) || '', valor: l && typeof l === 'object' ? l.cantidad : l });
          }
        }
      } else if ('cantidad' in s && !esCantLineaValida(s.cantidad)) {
        malasS.push({ linea: 0, nombre: s.articulo || '', valor: s.cantidad });
      }
      if (malasS.length) {
        const bodTxtS = bodsS[0] || '';
        problemas.push({
          modulo: 'inventario',
          tipo: 'inv-pedido-cantidad',
          tipoTitulo: 'Pedido con cantidad inválida',
          gravedad: 'alta',
          titulo: `${s.articulo || s.id}${bodTxtS ? ' · ' + bodTxtS : ''}`,
          detalle: detalleCantInvalida(malasS, 'El pedido'),
          id: s.id || '',
          sede: bodTxtS,
          fecha: diaCol(s.fecha),
          abrir: s.id ? { tipo: 'solicitud', id: s.id } : null
        });
      }
    }

    ordenarProblemas(problemas);
    return {
      modulo: 'inventario',
      revisados: { articulos: artsRevisados, movimientos: movsRevisados, compras: comprasRevisadas, solicitudes: solsRevisadas },
      problemas,
      duracionMs: Math.max(0, ahoraMsReloj() - t0),
      revisadoEn: new Date().toISOString()
    };
  }

  /* ==========================================================================
     2. VEHÍCULOS
     ========================================================================== */
  function revisarVehiculos(datos, opts) {
    const t0 = ahoraMsReloj();
    const o = opts || {};
    const d = datos || {};
    const vehs = comoLista(d.vehiculos);
    const ents = comoLista(d.entregas);
    const tans = comoLista(d.tanqueos);
    const novs = comoLista(d.novedades);

    const sedeFiltro = SEDES.includes(o.sede) ? o.sede : '';
    const enSede = s => (!sedeFiltro || s === sedeFiltro);
    const ahoraMs = o.ahora != null ? (o.ahora instanceof Date ? o.ahora.getTime() : Number(o.ahora)) : Date.now();

    const vehMap = new Map();
    const vehsAlcance = [];
    for (let i = 0; i < vehs.length; i++) {
      const v = vehs[i];
      if (v.id) vehMap.set(v.id, v);
      if (enSede(sedeDeDoc(v))) vehsAlcance.push(v);
    }

    const entsPorVeh = new Map();
    const maxKmPorVeh = new Map();
    const regMaxKm = (vId, kmVal, origen, fecha) => {
      if (!vId || !Number.isFinite(kmVal)) return;
      const cur = maxKmPorVeh.get(vId);
      if (!cur || kmVal > cur.km) maxKmPorVeh.set(vId, { km: kmVal, origen, fecha });
    };

    let entsRevisadas = 0;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      const v = e.vehiculoId ? vehMap.get(e.vehiculoId) : null;
      const sd = v ? sedeDeDoc(v) : sedeDeDoc(e);
      if (enSede(sd)) entsRevisadas++;
      if (!v) continue;
      let arr = entsPorVeh.get(v.id);
      if (!arr) { arr = []; entsPorVeh.set(v.id, arr); }
      const ms = msFecha(e.fecha);
      arr.push({ e, ms: Number.isFinite(ms) ? ms : 0, idx: i });
      const k = numEstricto(e.km);
      if (Number.isFinite(k)) regMaxKm(v.id, k, e.tipo === 'llegada' ? 'una llegada' : 'una salida', e.fecha);
    }

    // Tanqueos: carro inexistente, galones/valor <= 0, repetidos, y maxKm
    const tanDup = new Map();
    let tansRevisados = 0;
    const problemas = [];

    for (let i = 0; i < tans.length; i++) {
      const t = tans[i];
      const v = t.vehiculoId ? vehMap.get(t.vehiculoId) : null;
      const sd = v ? sedeDeDoc(v) : sedeDeDoc(t);
      if (!enSede(sd)) continue;
      tansRevisados++;

      const k = numEstricto(t.km);
      if (v && Number.isFinite(k)) regMaxKm(v.id, k, 'un tanqueo', t.fecha);

      const g = numEstricto(t.galones);
      const val = numEstricto(t.valor);

      if (!t.vehiculoId || !v) {
        problemas.push({
          modulo: 'vehiculos',
          tipo: 'veh-tanqueo-sin-carro',
          tipoTitulo: 'Tanqueo de un carro que no existe',
          gravedad: 'media',
          titulo: `${t.placa || t.vehiculoId || 'Sin placa'} · ${fmtFecha(t.fecha) || 'sin fecha'}`,
          detalle: `El tanqueo ${t.id || '(sin ID)'} apunta a un carro que ya no existe (${t.vehiculoId || 'sin ID'}).`,
          id: t.id || '',
          sede: sd,
          fecha: diaCol(t.fecha),
          abrir: null
        });
      }

      if (!(g > 0) || !(val > 0)) {
        const falta = (!(g > 0) && !(val > 0)) ? 'galones y valor' : (!(g > 0) ? 'galones' : 'valor');
        problemas.push({
          modulo: 'vehiculos',
          tipo: 'veh-tanqueo-invalido',
          tipoTitulo: 'Tanqueo con galones o valor en 0 o negativo',
          gravedad: 'alta',
          titulo: `${(v && v.placa) || t.placa || t.id} · ${fmtFecha(t.fecha) || 'sin fecha'}`,
          detalle: `Tiene ${falta} en 0 o negativo (galones: ${t.galones ?? 'vacío'}, valor: ${t.valor ?? 'vacío'}).`,
          id: t.id || (v ? v.id : ''),
          sede: sd,
          fecha: diaCol(t.fecha),
          abrir: v ? { tipo: 'carro', id: v.id } : null
        });
      } else if (v) {
        const dia = diaCol(t.fecha);
        if (dia) {
          const clave = `${v.id}|${dia}|${Math.round(val)}|${Math.round(g * 100)}`;
          let gr = tanDup.get(clave);
          if (!gr) { gr = { v, dia, val: Math.round(val), gal: g, items: [] }; tanDup.set(clave, gr); }
          gr.items.push(t);
        }
      }
    }

    tanDup.forEach(gr => {
      if (gr.items.length < 2) return;
      problemas.push({
        modulo: 'vehiculos',
        tipo: 'veh-tanqueo-repetido',
        tipoTitulo: 'Tanqueo repetido',
        gravedad: 'media',
        titulo: `${gr.v.placa || gr.v.id} · ${fmtFecha(gr.dia)}`,
        detalle: `Hay ${gr.items.length} tanqueos iguales el mismo día (${fmtDec(gr.gal)} gal · $ ${fmtNum(gr.val)}).`,
        id: gr.items[0].id || gr.v.id,
        sede: sedeDeDoc(gr.v),
        fecha: gr.dia,
        abrir: { tipo: 'carro', id: gr.v.id }
      });
    });

    // Novedades: sin carro o costo negativo + maxKm
    let novsRevisadas = 0;
    for (let i = 0; i < novs.length; i++) {
      const n = novs[i];
      const v = n.vehiculoId ? vehMap.get(n.vehiculoId) : null;
      const sd = v ? sedeDeDoc(v) : sedeDeDoc(n);
      if (!enSede(sd)) continue;
      novsRevisadas++;

      const k = numEstricto(n.km);
      if (v && Number.isFinite(k)) regMaxKm(v.id, k, 'una novedad', n.fecha);

      if (!n.vehiculoId || !v) {
        problemas.push({
          modulo: 'vehiculos',
          tipo: 'veh-novedad-sin-carro',
          tipoTitulo: 'Novedad sin carro',
          gravedad: 'media',
          titulo: `${n.placa || 'Sin placa'} · ${fmtFecha(n.fecha) || 'sin fecha'}`,
          detalle: `La novedad ${n.id || '(sin ID)'} («${String(n.descripcion || 'sin descripción').slice(0, 80)}») no tiene carro registrado.`,
          id: n.id || '',
          sede: sd,
          fecha: diaCol(n.fecha),
          abrir: null
        });
      }

      if (n.costo !== undefined && n.costo !== null && n.costo !== '') {
        const cNum = numEstricto(n.costo);
        if (Number.isNaN(cNum) || cNum < 0) {
          problemas.push({
            modulo: 'vehiculos',
            tipo: 'veh-novedad-costo-negativo',
            tipoTitulo: 'Novedad con costo negativo',
            gravedad: 'alta',
            titulo: `${(v && v.placa) || n.placa || n.id} · ${fmtFecha(n.fecha) || 'sin fecha'}`,
            detalle: `La novedad tiene costo inválido (${n.costo}). No puede ser negativo.`,
            id: n.id || (v ? v.id : ''),
            sede: sd,
            fecha: diaCol(n.fecha),
            abrir: v ? { tipo: 'carro', id: v.id } : null
          });
        }
      }
    }

    // Por cada vehículo en alcance: orden de km, km actual < max registrado, y en-uso > 3 días
    for (let i = 0; i < vehsAlcance.length; i++) {
      const v = vehsAlcance[i];
      const sd = sedeDeDoc(v);
      const mttos = Array.isArray(v.mttos) ? v.mttos : [];
      for (let j = 0; j < mttos.length; j++) {
        const m = mttos[j];
        if (!m || typeof m !== 'object') continue;
        const uk = numEstricto(m.ultimoKm);
        if (Number.isFinite(uk)) regMaxKm(v.id, uk, 'un mantenimiento', m.ultimaFecha);
        const hs = Array.isArray(m.hechos) ? m.hechos : [];
        for (let k = 0; k < hs.length; k++) {
          const h = hs[k];
          const hk = h ? numEstricto(h.km) : NaN;
          if (Number.isFinite(hk)) regMaxKm(v.id, hk, 'un mantenimiento', h.fecha);
        }
      }

      const lista = entsPorVeh.get(v.id) || [];
      if (lista.length > 1) {
        lista.sort((a, b) => (a.ms - b.ms) || ((a.e.tipo === 'salida' ? 0 : 1) - (b.e.tipo === 'salida' ? 0 : 1)) || (a.idx - b.idx));
      }

      let ultLleg = null;
      let salAbierta = null;
      for (let j = 0; j < lista.length; j++) {
        const e = lista[j].e;
        const k = numEstricto(e.km);
        if (!Number.isFinite(k)) continue;
        if (e.tipo === 'salida') {
          if (ultLleg && k < numEstricto(ultLleg.km)) {
            problemas.push({
              modulo: 'vehiculos',
              tipo: 'veh-km-orden',
              tipoTitulo: 'Kilometraje fuera de orden',
              gravedad: 'alta',
              titulo: `${v.placa || v.id} · Salida ${fmtFecha(e.fecha)}`,
              detalle: `La salida empieza en ${fmtNum(k)} km, menos que la llegada anterior (${fmtNum(ultLleg.km)} km).`,
              id: e.id || v.id,
              sede: sd,
              fecha: diaCol(e.fecha),
              abrir: { tipo: 'carro', id: v.id }
            });
          } else if (salAbierta && k < numEstricto(salAbierta.km)) {
            problemas.push({
              modulo: 'vehiculos',
              tipo: 'veh-km-orden',
              tipoTitulo: 'Kilometraje fuera de orden',
              gravedad: 'alta',
              titulo: `${v.placa || v.id} · Salida ${fmtFecha(e.fecha)}`,
              detalle: `La salida empieza en ${fmtNum(k)} km, menos que la salida anterior (${fmtNum(salAbierta.km)} km).`,
              id: e.id || v.id,
              sede: sd,
              fecha: diaCol(e.fecha),
              abrir: { tipo: 'carro', id: v.id }
            });
          }
          salAbierta = e;
        } else if (e.tipo === 'llegada') {
          if (salAbierta && k < numEstricto(salAbierta.km)) {
            problemas.push({
              modulo: 'vehiculos',
              tipo: 'veh-km-orden',
              tipoTitulo: 'Kilometraje fuera de orden',
              gravedad: 'alta',
              titulo: `${v.placa || v.id} · Llegada ${fmtFecha(e.fecha)}`,
              detalle: `La llegada marca ${fmtNum(k)} km, menos que la salida (${fmtNum(salAbierta.km)} km).`,
              id: e.id || v.id,
              sede: sd,
              fecha: diaCol(e.fecha),
              abrir: { tipo: 'carro', id: v.id }
            });
          } else if (!salAbierta && ultLleg && k < numEstricto(ultLleg.km)) {
            problemas.push({
              modulo: 'vehiculos',
              tipo: 'veh-km-orden',
              tipoTitulo: 'Kilometraje fuera de orden',
              gravedad: 'alta',
              titulo: `${v.placa || v.id} · Llegada ${fmtFecha(e.fecha)}`,
              detalle: `La llegada marca ${fmtNum(k)} km, menos que la llegada anterior (${fmtNum(ultLleg.km)} km).`,
              id: e.id || v.id,
              sede: sd,
              fecha: diaCol(e.fecha),
              abrir: { tipo: 'carro', id: v.id }
            });
          }
          ultLleg = e;
          salAbierta = null;
        }
      }

      // Regla 2: km actual del carro menor que el último km registrado
      const mx = maxKmPorVeh.get(v.id);
      const kmVeh = entero(v.km);
      if (mx && kmVeh < entero(mx.km)) {
        const diff = entero(mx.km) - kmVeh;
        problemas.push({
          modulo: 'vehiculos',
          tipo: 'veh-km-menor',
          tipoTitulo: 'Km del carro menor que el último registro',
          gravedad: 'alta',
          titulo: `${v.placa || v.id} (${fmtNum(kmVeh)} km)`,
          detalle: `El carro dice ${fmtNum(kmVeh)} km, pero ${mx.origen} registra ${fmtNum(mx.km)} km (diferencia −${fmtNum(diff)} km).`,
          id: v.id,
          sede: sd,
          fecha: diaCol(mx.fecha),
          abrir: { tipo: 'carro', id: v.id }
        });
      }

      // Regla 4: carro «en uso» hace más de 3 días sin entrega/llegada registrada
      if (v.estado === 'en-uso' && salAbierta) {
        const msSal = msFecha(salAbierta.fecha);
        if (Number.isFinite(msSal)) {
          const diasFuera = (ahoraMs - msSal) / 86400000;
          if (diasFuera > 3) {
            const dEnt = Math.floor(diasFuera);
            problemas.push({
              modulo: 'vehiculos',
              tipo: 'veh-en-uso-largo',
              tipoTitulo: 'Carro en uso hace más de 3 días',
              gravedad: 'media',
              titulo: `${v.placa || v.id}${v.conductor ? ' · ' + v.conductor : ''}`,
              detalle: `Lleva ${pl(dEnt, 'día', 'días')} en uso sin llegada registrada (salió el ${fmtFecha(salAbierta.fecha)}).`,
              id: v.id,
              sede: sd,
              fecha: diaCol(salAbierta.fecha),
              abrir: { tipo: 'carro', id: v.id }
            });
          }
        }
      }
    }

    ordenarProblemas(problemas);
    return {
      modulo: 'vehiculos',
      revisados: { vehiculos: vehsAlcance.length, entregas: entsRevisadas, tanqueos: tansRevisados, novedades: novsRevisadas },
      problemas,
      duracionMs: Math.max(0, ahoraMsReloj() - t0),
      revisadoEn: new Date().toISOString()
    };
  }

  /* ==========================================================================
     3. EQUIPOS
     ========================================================================== */
  function revisarEquipos(datos, opts) {
    const t0 = ahoraMsReloj();
    const o = opts || {};
    const d = datos || {};
    const eqs = comoLista(d.equipos);
    const hojas = comoLista(d.hojas);

    const sedeFiltro = SEDES.includes(o.sede) ? o.sede : '';
    const enSede = s => (!sedeFiltro || s === sedeFiltro);

    const eqMap = new Map();
    const eqsAlcance = [];
    for (let i = 0; i < eqs.length; i++) {
      const e = eqs[i];
      if (e.id) eqMap.set(e.id, e);
      if (enSede(sedeDeDoc(e))) eqsAlcance.push(e);
    }

    const actasPorEq = new Map();
    const problemas = [];
    let hojasRevisadas = 0;

    for (let i = 0; i < hojas.length; i++) {
      const h = hojas[i];
      const sdH = sedeDeDoc(h);
      if (enSede(sdH)) hojasRevisadas++;

      const items = Array.isArray(h.equipos) ? h.equipos.filter(x => x && typeof x === 'object' && x.id) : [];
      const idsEnt = new Set();
      for (let j = 0; j < items.length; j++) idsEnt.add(items[j].id);

      const devs = Array.isArray(h.devoluciones) ? h.devoluciones.filter(x => x && typeof x === 'object') : [];
      const idsDev = new Set();
      const fEnt = diaCol(h.fecha || h.en);

      for (let j = 0; j < devs.length; j++) {
        const dv = devs[j];
        const dIds = Array.isArray(dv.equipos) ? dv.equipos : [];
        const fDev = diaCol(dv.fecha || dv.en);
        for (let k = 0; k < dIds.length; k++) {
          const eqId = dIds[k];
          idsDev.add(eqId);
          const eqObj = eqMap.get(eqId);
          const sdItem = eqObj ? sedeDeDoc(eqObj) : sdH;
          if (!enSede(sdItem)) continue;

          // Regla 3a: devolución de un equipo que no estaba en la entrega del acta
          if (!idsEnt.has(eqId)) {
            problemas.push({
              modulo: 'equipos',
              tipo: 'eq-devolucion-sin-entrega',
              tipoTitulo: 'Devolución sin entrega previa',
              gravedad: 'alta',
              titulo: `${(eqObj && eqObj.serial) || eqId} · ${numActa(h)}`,
              detalle: `Figura devuelto en el acta ${numActa(h)} (${h.persona || 'sin nombre'}), pero ese equipo no está en la entrega de esa acta.`,
              id: h.id || eqId,
              sede: sdItem,
              fecha: fDev,
              abrir: h.id ? { tipo: 'acta', id: h.id } : (eqObj ? { tipo: 'equipo', id: eqObj.id } : null)
            });
          } else if (fDev && fEnt && fDev < fEnt) {
            problemas.push({
              modulo: 'equipos',
              tipo: 'eq-devolucion-sin-entrega',
              tipoTitulo: 'Devolución sin entrega previa',
              gravedad: 'media',
              titulo: `${(eqObj && eqObj.serial) || eqId} · ${numActa(h)}`,
              detalle: `La devolución (${fmtFecha(fDev)}) tiene fecha anterior a la entrega del acta ${numActa(h)} (${fmtFecha(fEnt)}).`,
              id: h.id || eqId,
              sede: sdItem,
              fecha: fDev,
              abrir: h.id ? { tipo: 'acta', id: h.id } : (eqObj ? { tipo: 'equipo', id: eqObj.id } : null)
            });
          }
        }
      }

      const msH = msFecha(h.fecha || h.en);
      for (let j = 0; j < items.length; j++) {
        const eqId = items[j].id;
        let arr = actasPorEq.get(eqId);
        if (!arr) { arr = []; actasPorEq.set(eqId, arr); }
        arr.push({ h, devuelto: idsDev.has(eqId), ms: Number.isFinite(msH) ? msH : 0, idx: i });
      }
    }

    for (let i = 0; i < eqsAlcance.length; i++) {
      const e = eqsAlcance[i];
      const sd = sedeDeDoc(e);
      const acts = (actasPorEq.get(e.id) || []).slice().sort((a, b) => (a.ms - b.ms) || (a.idx - b.idx));
      const abiertas = acts.filter(x => !x.devuelto);
      const etiqEq = `${e.serial || e.id}${e.tipo ? ' · ' + e.tipo : ''}`;

      // Regla 1: equipo asignado sin acta de entrega, o con acta abierta sin firma
      if (e.estado === 'asignado') {
        if (acts.length === 0) {
          problemas.push({
            modulo: 'equipos',
            tipo: 'eq-asignado-sin-acta',
            tipoTitulo: 'Equipo asignado sin acta de entrega',
            gravedad: 'alta',
            titulo: etiqEq,
            detalle: `Dice «Asignado»${e.asignadoA ? ' a ' + e.asignadoA : ''}, pero no tiene ningún acta de entrega registrada.`,
            id: e.id,
            sede: sd,
            fecha: '',
            abrir: { tipo: 'equipo', id: e.id }
          });
        } else {
          for (let j = 0; j < abiertas.length; j++) {
            const h = abiertas[j].h;
            if (!h.firmaPersona || !String(h.firmaPersona).trim()) {
              problemas.push({
                modulo: 'equipos',
                tipo: 'eq-acta-sin-firma',
                tipoTitulo: 'Acta de entrega sin firma',
                gravedad: 'media',
                titulo: `${etiqEq} · ${numActa(h)}`,
                detalle: `El acta ${numActa(h)} (${h.persona || 'sin nombre'}) no tiene firma de quien recibió el equipo.`,
                id: h.id || e.id,
                sede: sd,
                fecha: diaCol(h.fecha || h.en),
                abrir: h.id ? { tipo: 'acta', id: h.id } : { tipo: 'equipo', id: e.id }
              });
            }
          }
        }
      }

      // Regla 2: entregado a dos personas a la vez (dos o más entregas abiertas sin devolución)
      if (abiertas.length >= 2) {
        const listaAct = abiertas.map(x => `${numActa(x.h)} (${x.h.persona || 'sin nombre'})`).join(', ');
        problemas.push({
          modulo: 'equipos',
          tipo: 'eq-doble-entrega',
          tipoTitulo: 'Equipo entregado a dos personas a la vez',
          gravedad: 'alta',
          titulo: etiqEq,
          detalle: `Tiene ${abiertas.length} entregas abiertas sin devolución: ${listaAct}.`,
          id: e.id,
          sede: sd,
          fecha: diaCol(abiertas[abiertas.length - 1].h.fecha || abiertas[abiertas.length - 1].h.en),
          abrir: { tipo: 'equipo', id: e.id }
        });
      }

      // Regla 3b: devolución sin entrega previa en el historial del equipo
      const hist = Array.isArray(e.historial) ? e.historial.filter(p => p && typeof p === 'object' && (p.tipo === 'entrega' || p.tipo === 'devolucion')) : [];
      if (hist.length) {
        const pasos = hist.map((p, idx) => ({ p, ms: msFecha(p.fecha), idx }));
        pasos.sort((a, b) => ((Number.isFinite(a.ms) ? a.ms : 0) - (Number.isFinite(b.ms) ? b.ms : 0)) || ((a.p.tipo === 'entrega' ? 0 : 1) - (b.p.tipo === 'entrega' ? 0 : 1)) || (a.idx - b.idx));
        let abiertasHist = 0;
        for (let j = 0; j < pasos.length; j++) {
          const p = pasos[j].p;
          if (p.tipo === 'entrega') {
            abiertasHist++;
          } else if (p.tipo === 'devolucion') {
            if (abiertasHist > 0) {
              abiertasHist--;
            } else {
              const fDev = diaCol(p.fecha);
              const hayActaAntes = acts.some(a => {
                const fa = diaCol(a.h.fecha || a.h.en);
                return !fDev || !fa || fa <= fDev;
              });
              if (!hayActaAntes) {
                problemas.push({
                  modulo: 'equipos',
                  tipo: 'eq-devolucion-sin-entrega',
                  tipoTitulo: 'Devolución sin entrega previa',
                  gravedad: 'alta',
                  titulo: etiqEq,
                  detalle: `Tiene una devolución${fDev ? ' el ' + fmtFecha(fDev) : ''}${p.persona ? ' (' + p.persona + ')' : ''} sin una entrega registrada antes.`,
                  id: e.id,
                  sede: sd,
                  fecha: fDev,
                  abrir: { tipo: 'equipo', id: e.id }
                });
                break;
              }
            }
          }
        }
      }

      // Regla 4: estado del equipo distinto a lo que dice su última acta
      if (e.estado !== 'baja') {
        if ((e.estado === 'bodega' || e.estado === 'recibido') && abiertas.length > 0) {
          const ult = abiertas[abiertas.length - 1].h;
          const estTxt = e.estado === 'bodega' ? 'En bodega' : 'En Recibidos';
          problemas.push({
            modulo: 'equipos',
            tipo: 'eq-estado-vs-acta',
            tipoTitulo: 'Estado distinto a su última acta',
            gravedad: 'alta',
            titulo: etiqEq,
            detalle: `Dice «${estTxt}», pero tiene entrega abierta en ${numActa(ult)} (${ult.persona || 'sin nombre'}).`,
            id: e.id,
            sede: sd,
            fecha: diaCol(ult.fecha || ult.en),
            abrir: { tipo: 'equipo', id: e.id }
          });
        } else if (e.estado === 'asignado' && acts.length > 0 && abiertas.length === 0) {
          const ult = acts[acts.length - 1].h;
          problemas.push({
            modulo: 'equipos',
            tipo: 'eq-estado-vs-acta',
            tipoTitulo: 'Estado distinto a su última acta',
            gravedad: 'alta',
            titulo: etiqEq,
            detalle: `Dice «Asignado», pero su última acta (${numActa(ult)}) ya tiene devolución registrada.`,
            id: e.id,
            sede: sd,
            fecha: diaCol(ult.fecha || ult.en),
            abrir: { tipo: 'equipo', id: e.id }
          });
        }
      }

      // Regla 5: equipo de baja con entrega abierta
      if (e.estado === 'baja' && abiertas.length > 0) {
        const ult = abiertas[abiertas.length - 1].h;
        problemas.push({
          modulo: 'equipos',
          tipo: 'eq-baja-entrega-abierta',
          tipoTitulo: 'Equipo de baja con entrega abierta',
          gravedad: 'alta',
          titulo: etiqEq,
          detalle: `Está dado de baja pero sigue con entrega abierta en ${numActa(ult)} (${ult.persona || 'sin nombre'}).`,
          id: e.id,
          sede: sd,
          fecha: diaCol(ult.fecha || ult.en),
          abrir: { tipo: 'equipo', id: e.id }
        });
      }
    }

    ordenarProblemas(problemas);
    return {
      modulo: 'equipos',
      revisados: { equipos: eqsAlcance.length, hojas: hojasRevisadas },
      problemas,
      duracionMs: Math.max(0, ahoraMsReloj() - t0),
      revisadoEn: new Date().toISOString()
    };
  }

  function revisar(modulo, datos, opts) {
    if (modulo === 'inventario') return revisarInventario(datos, opts);
    if (modulo === 'vehiculos') return revisarVehiculos(datos, opts);
    if (modulo === 'equipos') return revisarEquipos(datos, opts);
    return { modulo: String(modulo || ''), revisados: {}, problemas: [], duracionMs: 0, revisadoEn: new Date().toISOString() };
  }

  /* ==========================================================================
     AYUDAS DE PANTALLA (Consultar, Resumen y hoja #shDetalle)
     ========================================================================== */
  function resumenRevisados(res) {
    const r = (res && res.revisados) || {};
    if (res && res.modulo === 'inventario') {
      return `revisé ${pl(r.articulos || 0, 'artículo', 'artículos')} y ${pl(r.movimientos || 0, 'movimiento', 'movimientos')}`;
    }
    if (res && res.modulo === 'vehiculos') {
      const regs = (r.entregas || 0) + (r.tanqueos || 0) + (r.novedades || 0);
      return `revisé ${pl(r.vehiculos || 0, 'carro', 'carros')} y ${pl(regs, 'registro', 'registros')}`;
    }
    if (res && res.modulo === 'equipos') {
      return `revisé ${pl(r.equipos || 0, 'equipo', 'equipos')} y ${pl(r.hojas || 0, 'acta', 'actas')}`;
    }
    return '';
  }

  function resumenRevisadosLargo(res) {
    const r = (res && res.revisados) || {};
    if (res && res.modulo === 'inventario') {
      return r.solicitudes
        ? `Revisé ${pl(r.articulos || 0, 'artículo', 'artículos')}, ${pl(r.movimientos || 0, 'movimiento', 'movimientos')}, ${pl(r.compras || 0, 'compra', 'compras')} y ${pl(r.solicitudes, 'pedido', 'pedidos')}`
        : `Revisé ${pl(r.articulos || 0, 'artículo', 'artículos')}, ${pl(r.movimientos || 0, 'movimiento', 'movimientos')} y ${pl(r.compras || 0, 'compra', 'compras')}`;
    }
    if (res && res.modulo === 'vehiculos') {
      return `Revisé ${pl(r.vehiculos || 0, 'carro', 'carros')}, ${pl(r.entregas || 0, 'salida/llegada', 'salidas y llegadas')}, ${pl(r.tanqueos || 0, 'tanqueo', 'tanqueos')} y ${pl(r.novedades || 0, 'novedad', 'novedades')}`;
    }
    if (res && res.modulo === 'equipos') {
      return `Revisé ${pl(r.equipos || 0, 'equipo', 'equipos')} y ${pl(r.hojas || 0, 'acta', 'actas')}`;
    }
    return '';
  }

  function textoTiempo(res) {
    const hora = formatearHora(res && res.revisadoEn);
    const dur = formatearDuracion(res && res.duracionMs);
    return hora ? `Revisado a las ${hora} en ${dur}` : `Revisado en ${dur}`;
  }

  function resumenGravedades(problemas) {
    const c = { alta: 0, media: 0, baja: 0 };
    (problemas || []).forEach(p => { if (p.gravedad in c) c[p.gravedad]++; });
    return [
      c.alta ? `${c.alta} ${c.alta === 1 ? 'alta' : 'altas'}` : '',
      c.media ? `${c.media} ${c.media === 1 ? 'media' : 'medias'}` : '',
      c.baja ? `${c.baja} ${c.baja === 1 ? 'baja' : 'bajas'}` : ''
    ].filter(Boolean).join(' · ');
  }

  function tarjetaHtml(res, opts) {
    if (!res) return '';
    const o = opts || {};
    const ps = Array.isArray(res.problemas) ? res.problemas : [];
    const n = ps.length;
    const hayAlta = ps.some(p => p.gravedad === 'alta');
    const estadoCl = n === 0 ? 'cuadre-ok' : (hayAlta ? 'cuadre-peligro' : 'cuadre-aviso');
    const icono = n === 0 ? 'checkCirculo' : 'aviso';
    const titulo = n === 0
      ? `Todo cuadra — ${resumenRevisados(res)}`
      : `${n === 1 ? '1 cosa no cuadra' : `${fmtNum(n)} cosas no cuadran`} — ver`;
    const gravTxt = n > 0 ? resumenGravedades(ps) : '';
    const metas = [textoTiempo(res), o.alcance || '', gravTxt].filter(Boolean).join(' · ');
    const aria = n === 0 ? `Cuadre: ${titulo}. Toca para ver el detalle.` : `Cuadre: ${titulo}. ${gravTxt}.`;

    return `<section class="cuadre-card ${estadoCl}" data-cuadre-card="${esH(res.modulo)}" aria-label="Cuadre de cuentas">
      <button type="button" class="cuadre-main" data-cuadre-ver aria-label="${esH(aria)}">
        <span class="cuadre-ico" aria-hidden="true">${ico(icono)}</span>
        <span class="cuadre-txt">
          <span class="cuadre-etq">Cuadre</span>
          <b class="cuadre-tit">${esH(titulo)}</b>
          <span class="cuadre-meta">${esH(metas)}</span>
        </span>
        <span class="cuadre-ir" aria-hidden="true">${ico('flecha')}</span>
      </button>
      <div class="cuadre-acc">
        <button type="button" class="btn small ghost cuadre-revisar" data-cuadre-revisar>${ico('reintentar')}Revisar otra vez</button>
      </div>
    </section>`;
  }

  function lineaResumenHtml(res, opts) {
    if (!res) return '';
    const o = opts || {};
    const ps = Array.isArray(res.problemas) ? res.problemas : [];
    const n = ps.length;
    const hayAlta = ps.some(p => p.gravedad === 'alta');
    const estadoCl = n === 0 ? 'cuadre-ok' : (hayAlta ? 'cuadre-peligro' : 'cuadre-aviso');
    const icono = n === 0 ? 'checkCirculo' : 'aviso';
    const txt = n === 0
      ? 'Cuadre: todo cuadra'
      : `Cuadre: ${n === 1 ? '1 no cuadra' : `${fmtNum(n)} no cuadran`}`;
    const extra = o.alcance ? `${o.alcance} · ${resumenRevisados(res)}` : resumenRevisados(res);
    return `<button type="button" class="cuadre-linea clic ${estadoCl}" data-cuadre-ir="${esH(res.modulo)}" aria-label="${esH(`${txt}. Ir a Consultar.`)}">
      <span class="cuadre-linea-izq">
        <span class="cuadre-ico" aria-hidden="true">${ico(icono)}</span>
        <b>${esH(txt)}</b>
        <span class="cuadre-linea-meta">${esH(extra)}</span>
      </span>
      <span class="cuadre-ir" aria-hidden="true">${ico('flecha')}</span>
    </button>`;
  }

  function abrirDetalle(res, opts) {
    if (!res || typeof window === 'undefined' || !window.Detalle) return;
    const o = opts || {};
    const ps = Array.isArray(res.problemas) ? res.problemas : [];
    const n = ps.length;
    const modTit = { inventario: 'Inventario', vehiculos: 'Vehículos', equipos: 'Equipos' }[res.modulo] || res.modulo;
    const subPartes = [
      resumenRevisadosLargo(res),
      o.alcance || '',
      textoTiempo(res)
    ].filter(Boolean);

    const filas = ps.map(p => ({
      grupo: p.tipoTitulo || p.tipo,
      grupoBadge: GRAV_TXT[p.gravedad] || p.gravedad,
      grupoClase: GRAV_CLASE[p.gravedad] || 's-pend',
      titulo: p.titulo,
      sub: p.detalle,
      fecha: p.fecha ? fmtFecha(p.fecha) : '',
      sede: p.sede ? (res.modulo === 'inventario' ? p.sede : 'Sede ' + p.sede) : '',
      estado: GRAV_TXT[p.gravedad] || p.gravedad,
      estadoClase: GRAV_CLASE[p.gravedad] || 's-pend',
      tono: GRAV_TONO[p.gravedad] || 'pend',
      sinAbrir: !(p.abrir && typeof o.abrirProblema === 'function'),
      abrir: p.abrir && typeof o.abrirProblema === 'function' ? () => o.abrirProblema(p) : null,
      raw: p,
      datos: {
        gravedad: GRAV_TXT[p.gravedad] || p.gravedad,
        tipo: p.tipoTitulo || p.tipo,
        titulo: p.titulo || '',
        detalle: p.detalle || '',
        ubicacion: p.sede || '',
        fecha: p.fecha || '',
        id: p.id || ''
      }
    }));

    window.Detalle.abrir({
      titulo: `Cuadre · ${modTit}`,
      sub: subPartes.join(' · '),
      agrupar: true,
      columnas: [
        { t: 'Gravedad', k: 'gravedad', ancho: 12 },
        { t: 'Tipo de problema', k: 'tipo', ancho: 28 },
        { t: 'Registro', k: 'titulo', ancho: 28 },
        { t: 'Qué no cuadra', k: 'detalle', ancho: 44 },
        { t: res.modulo === 'inventario' ? 'Bodega' : 'Sede', k: 'ubicacion', ancho: 14 },
        { t: 'Fecha', k: 'fecha', ancho: 14 },
        { t: 'ID', k: 'id', ancho: 14 }
      ],
      filas,
      total: n > 0 ? { etiqueta: 'Problemas encontrados', valor: `${n} (${resumenGravedades(ps)})` } : null,
      vacio: {
        icono: 'checkCirculo',
        titulo: 'Todo cuadra',
        sub: `${resumenRevisadosLargo(res)}. No se encontraron diferencias ni registros incoherentes.`
      },
      accionExtra: typeof o.revisarOtraVez === 'function' ? {
        texto: 'Revisar otra vez',
        icono: 'reintentar',
        alTocar: () => {
          const nuevo = o.revisarOtraVez();
          if (nuevo) abrirDetalle(nuevo, o);
        }
      } : null,
      consultar: typeof o.irConsultar === 'function' ? o.irConsultar : null,
      excel: { archivo: `Cuadre ${modTit}`, boton: 'Descargar Excel' }
    });
  }

  window.Cuadre = Object.freeze({
    revisarInventario,
    revisarVehiculos,
    revisarEquipos,
    revisar,
    resumenRevisados,
    formatearHora,
    formatearDuracion,
    tarjetaHtml,
    lineaResumenHtml,
    abrirDetalle
  });
})();
