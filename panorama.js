/* panorama.js — Tablero Panorama en Inicio para quienes ven todo con detalle (Jefe, Consulta y Administrador).
   Expone window.Panorama = Object.freeze({ pintar(contenedor) }).
   Lee window.App y los módulos visibles de la persona actual sin modificar otros archivos. */
(function () {
  'use strict';

  const A = () => window.App;
  const esH = v => (A() && A().esH
    ? A().esH(v)
    : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const num = v => Number(v) || 0;
  const ico = n => (window.ico ? window.ico(n) : '');
  const recorta = (t, max) => {
    const s = String(t || '').trim();
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  };

  const ROLES_PANORAMA = ['jefe', 'consulta', 'admin'];
  const SINGULAR = { unidades: 'unidad', pares: 'par', cajas: 'caja', resmas: 'resma', rollos: 'rollo', galones: 'galón', paquetes: 'paquete' };
  const TIPO_NOV = { llanta: 'Llanta', choque: 'Choque', rayon: 'Rayón', mantenimiento: 'Mantenimiento', otro: 'Otro' };
  const EST_CO = {
    pedido: ['Por autorizar', 's-org'],
    'por-gerente': ['Falta el Gerente', 's-org'],
    autorizado: ['Por comprar', 's-listo'],
    comprado: ['Comprada', 's-listo'],
    recibido: ['Recibida', 's-disco'],
    rechazado: ['Rechazada', 'none'],
    'sin-autorizar': ['Sin autorizar', 's-peligro']
  };
  const ACTIVA_REU = ['programada', 'reprogramada'];

  const enlazados = new WeakSet();

  const cantTxt = (n, unidad) => `${num(n)} ${num(n) === 1 ? (SINGULAR[unidad] || unidad || '') : (unidad || '')}`.trim();
  const galTxt = v => Number(v || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const bodegaDe = a => {
    const bs = window.DEMO && Array.isArray(window.DEMO.BODEGAS) ? window.DEMO.BODEGAS : ['Riohacha', 'Guamal', 'Bogotá'];
    return a && bs.includes(a.bodega) ? a.bodega : 'Riohacha';
  };
  const sedeDe = x => (window.DEMO && typeof window.DEMO.sedeDe === 'function' ? window.DEMO.sedeDe(x) : (x && x.sede) || 'Bogotá');
  const veCantidades = p => (window.DEMO && typeof window.DEMO.funcionDe === 'function' ? !!window.DEMO.funcionDe(p, 'veCantidades') : true);

  function puedeVer(mod) {
    const App = A();
    if (!App || !App.S || !App.S.persona) return false;
    if (typeof App.puedeVer === 'function') return App.puedeVer(mod);
    const perm = App.S.persona.permisos && App.S.persona.permisos[mod];
    return !!perm && perm !== 'no';
  }

  function moduloObj(mod) {
    return ({ equipos: window.Equipos, inventario: window.Inventario, vehiculos: window.Vehiculos, reuniones: window.Reuniones })[mod] || null;
  }

  /** Devuelve la primera sección de `preferidas` que el rol actual sí puede abrir en ese módulo. */
  function secValida(mod, preferidas) {
    const m = moduloObj(mod);
    const secs = m && typeof m.secciones === 'function' ? m.secciones() : [];
    const claves = secs.map(x => x[0]);
    for (const k of preferidas) {
      if (claves.includes(k)) return k;
    }
    return claves[0] || '';
  }

  function msDe(f) {
    if (!f) return null;
    if (f instanceof Date) return Number.isFinite(f.getTime()) ? f.getTime() : null;
    const s = String(f).trim();
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    const t = d ? new Date(+d[1], +d[2] - 1, +d[3], 12).getTime() : Date.parse(s);
    return Number.isFinite(t) ? t : null;
  }

  function haceTexto(f) {
    const App = A();
    const s = String(f || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const d = App.diasHasta ? App.diasHasta(s) : null;
      if (d === 0) return 'hoy';
      if (d === -1) return 'ayer';
      if (d != null && d < -1 && d >= -30) return `hace ${-d} días`;
      return App.fechaCorta ? App.fechaCorta(s) : s;
    }
    const t = Date.parse(s);
    if (!Number.isFinite(t)) return '';
    const dif = Date.now() - t;
    if (dif >= -60000 && dif < 30 * 86400000 && typeof App.hace === 'function') {
      return App.hace(s) || (App.fechaCorta ? App.fechaCorta(s) : '');
    }
    return App.fechaCorta ? App.fechaCorta(s) : '';
  }

  function pill(txt, clase) {
    return `<span class="pill ${esH(clase)}">${esH(txt)}</span>`;
  }

  // Sin cifras propias: las cifras ya están arriba en «Lo pendiente» (dos filas de números parecidos confundían).

  function construirAtencion(p, d) {
    const App = A();
    const hoy = App.hoyISO ? App.hoyISO() : '';
    const grupos = [];

    // 1. Inventario: artículos agotados y bajos
    if (puedeVer('inventario')) {
      const conCant = veCantidades(p);
      const secEx = secValida('inventario', ['existencias', 'resumen']);
      let itemsArt = [];
      if (conCant) {
        const arts = Array.isArray(d.articulos) ? d.articulos : [];
        itemsArt = arts
          .filter(a => num(a.cantidad) <= 0 || num(a.cantidad) <= num(a.minimo))
          .sort((x, y) => {
            const ex = num(x.cantidad) <= 0 ? 0 : 1;
            const ey = num(y.cantidad) <= 0 ? 0 : 1;
            return ex - ey || num(x.cantidad) - num(y.cantidad) || String(x.nombre || '').localeCompare(String(y.nombre || ''), 'es');
          })
          .map(a => {
            const agotado = num(a.cantidad) <= 0;
            const detalle = agotado
              ? `${bodegaDe(a)} · 0 de ${num(a.minimo)} mín.${a.categoria ? ' · ' + a.categoria : ''}`
              : `${bodegaDe(a)} · ${cantTxt(a.cantidad, a.unidad)} (mín. ${num(a.minimo)})`;
            return {
              nombre: a.nombre || 'Artículo',
              detalle,
              estado: agotado ? 'Agotado' : 'Bajo del mínimo',
              clase: agotado ? 's-peligro' : 's-warn',
              mod: 'inventario',
              sec: secEx
            };
          });
      } else if (Array.isArray(d.disponibilidad)) {
        itemsArt = d.disponibilidad
          .filter(a => !a.hay)
          .sort((x, y) => String(x.nombre || '').localeCompare(String(y.nombre || ''), 'es'))
          .map(a => ({
            nombre: a.nombre || 'Artículo',
            detalle: [bodegaDe(a), a.categoria].filter(Boolean).join(' · '),
            estado: 'No hay',
            clase: 's-peligro',
            mod: 'inventario',
            sec: secEx
          }));
      }
      if (itemsArt.length) {
        grupos.push({
          titulo: 'Bodega · Agotados y bajos',
          icono: 'caja',
          mod: 'inventario',
          sec: secEx,
          items: itemsArt
        });
      }

      // 2. Inventario: compras por autorizar o por comprar
      const secCom = secValida('inventario', ['compras', 'resumen']);
      const compras = (Array.isArray(d.compras) ? d.compras : [])
        .filter(c => c.estado === 'pedido' || c.estado === 'por-gerente' || c.estado === 'autorizado')
        .sort((x, y) => {
          const prio = e => (e === 'por-gerente' ? 0 : e === 'pedido' ? 1 : 2);
          return prio(x.estado) - prio(y.estado) || String(x.fechaPedido || '').localeCompare(String(y.fechaPedido || ''));
        })
        .map(c => {
          const est = EST_CO[c.estado] || [c.estado, 's-pend'];
          const nombre = c.que || (Array.isArray(c.lineas) && c.lineas[0] && c.lineas[0].que) || 'Compra';
          const detalle = [
            c.pide ? `Pidió ${c.pide}` : '',
            num(c.valorAprox) > 0 && App.cop ? App.cop(c.valorAprox) : '',
            c.fechaPedido && App.fechaCorta ? App.fechaCorta(c.fechaPedido) : ''
          ].filter(Boolean).join(' · ');
          return {
            nombre,
            detalle,
            estado: est[0],
            clase: est[1],
            mod: 'inventario',
            sec: secCom
          };
        });
      if (compras.length) {
        grupos.push({
          titulo: 'Compras · Por autorizar o comprar',
          icono: 'carrito',
          mod: 'inventario',
          sec: secCom,
          items: compras
        });
      }
    }

    // 3. Vehículos: documentos vencidos o por vencer y novedades sin revisar
    if (puedeVer('vehiculos')) {
      const secCar = secValida('vehiculos', ['carros', 'resumen']);
      const secNov = secValida('vehiculos', ['novedades', 'carros']);
      const vs = Array.isArray(d.vehiculos) ? d.vehiculos : [];
      const novs = Array.isArray(d.novedades) ? d.novedades : [];
      const itemsVeh = [];

      vs.forEach(v => {
        ['soat', 'tecno'].forEach(k => {
          const dias = App.diasHasta ? App.diasHasta(v[k]) : null;
          if (dias != null && dias > 30) return;
          const docNom = k === 'soat' ? 'SOAT' : 'Técnico-mecánica';
          const vencido = dias == null || dias < 0;
          const detTiempo = dias == null
            ? 'sin fecha anotada'
            : dias < 0
              ? `venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}`
              : dias === 0
                ? 'vence hoy'
                : `vence en ${dias} ${dias === 1 ? 'día' : 'días'}`;
          itemsVeh.push({
            urg: vencido ? 0 : 2,
            ord: dias == null ? -9999 : dias,
            nombre: [v.placa || 'Carro', [v.marca, v.modelo].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
            detalle: `${docNom}: ${detTiempo} · ${sedeDe(v)}`,
            estado: dias == null ? 'Sin fecha' : vencido ? 'Vencido' : 'Por vencer',
            clase: vencido ? 's-peligro' : 's-warn',
            mod: 'vehiculos',
            sec: secCar
          });
        });
      });

      novs.filter(n => !n.revisada).forEach(n => {
        const v = vs.find(x => x.id === n.vehiculoId);
        const placa = n.placa || (v && v.placa) || 'Carro';
        const tipoTxt = TIPO_NOV[n.tipo] || 'Novedad';
        itemsVeh.push({
          urg: 1,
          ord: -(msDe(n.fecha) || 0),
          nombre: `${placa} · ${tipoTxt}`,
          detalle: [recorta(n.descripcion || 'Novedad sin revisar', 62), n.reporta || ''].filter(Boolean).join(' · '),
          estado: 'Sin revisar',
          clase: 's-org',
          mod: 'vehiculos',
          sec: secNov
        });
      });

      itemsVeh.sort((x, y) => x.urg - y.urg || x.ord - y.ord);
      if (itemsVeh.length) {
        const soloNovs = itemsVeh.every(it => it.sec === secNov);
        grupos.push({
          titulo: 'Vehículos · Documentos y novedades',
          icono: 'carro',
          mod: 'vehiculos',
          sec: soloNovs ? secNov : secCar,
          items: itemsVeh
        });
      }
    }

    // 4. Equipos: actas por revisar y tareas atrasadas
    if (puedeVer('equipos')) {
      const secAct = secValida('equipos', ['actas', 'resumen', 'equipos']);
      const secTar = secValida('equipos', ['agenda', 'hacer', 'resumen', 'equipos']);
      const itemsEq = [];

      const tareasAtr = (Array.isArray(d.tareasEq) ? d.tareasEq : [])
        .filter(t => t.estado === 'pendiente' && hoy && String(t.fecha || '') < hoy)
        .sort((x, y) => String(x.fecha || '').localeCompare(String(y.fecha || '')));
      tareasAtr.forEach(t => {
        const tipo = t.tipo === 'backup' ? 'Backup' : 'Mantenimiento';
        const detalle = [
          t.fecha && App.fechaCorta ? `Para el ${App.fechaCorta(t.fecha)}` : '',
          sedeDe(t),
          t.nota ? recorta(t.nota, 46) : ''
        ].filter(Boolean).join(' · ');
        itemsEq.push({
          nombre: `${t.serial || 'Equipo'} · ${tipo}`,
          detalle,
          estado: 'Atrasada',
          clase: 's-peligro',
          mod: 'equipos',
          sec: secTar
        });
      });

      const actasPend = (Array.isArray(d.hojas) ? d.hojas : [])
        .filter(h => h.revision === 'pendiente')
        .sort((x, y) => String(x.en || x.fecha || '').localeCompare(String(y.en || y.fecha || '')));
      actasPend.forEach(h => {
        const numA = 'AC-' + String(h.numero || 0).padStart(4, '0');
        const cantEq = Array.isArray(h.equipos) ? h.equipos.length : 0;
        const detalle = [
          sedeDe(h),
          (h.en || h.fecha) && App.fechaCorta ? App.fechaCorta(h.en || h.fecha) : '',
          cantEq ? `${cantEq} ${cantEq === 1 ? 'equipo' : 'equipos'}` : ''
        ].filter(Boolean).join(' · ');
        itemsEq.push({
          nombre: `${numA} · ${h.persona || 'Sin nombre'}`,
          detalle,
          estado: 'Por revisar',
          clase: 's-org',
          mod: 'equipos',
          sec: secAct
        });
      });

      if (itemsEq.length) {
        grupos.push({
          titulo: 'Equipos · Actas y tareas',
          icono: 'equipos',
          mod: 'equipos',
          sec: actasPend.length >= tareasAtr.length ? secAct : secTar,
          items: itemsEq
        });
      }
    }

    // 5. Reuniones próximas sin carro o sin logística
    if (puedeVer('reuniones')) {
      const secReu = secValida('reuniones', ['proximas', 'resumen']);
      const necs = Array.isArray(d.necesidades) ? d.necesidades : [];
      const porReu = window.UI && window.UI.agrupar ? window.UI.agrupar(necs, 'reunionId') : null;
      const rs = (Array.isArray(d.reuniones) ? d.reuniones : [])
        .filter(r => ACTIVA_REU.includes(r.estado) && (!hoy || String(r.fecha || '') >= hoy))
        .sort((x, y) => String(x.fecha || '').localeCompare(String(y.fecha || '')) || String(x.hora || '').localeCompare(String(y.hora || '')));

      const itemsReu = [];
      rs.forEach(r => {
        const ns = porReu ? (porReu.get(r.id) || []) : necs.filter(n => n.reunionId === r.id);
        const sinCarro = ns.some(n => n.tipo === 'carros' && !['autorizado', 'listo', 'cancelado'].includes(n.estado));
        const sinLog = ns.some(n => n.tipo === 'logistica' && !['autorizado', 'listo', 'cancelado'].includes(n.estado));
        if (!sinCarro && !sinLog) return;
        const faltaTxt = sinCarro && sinLog ? 'Sin carro ni logística' : sinCarro ? 'Sin carro' : 'Sin logística';
        const detalle = [
          r.fecha && App.fechaCorta ? App.fechaCorta(r.fecha) : '',
          r.lugar || '',
          num(r.asistentes) > 0 ? `${num(r.asistentes)} personas` : ''
        ].filter(Boolean).join(' · ');
        itemsReu.push({
          nombre: r.comunidad || 'Reunión',
          detalle,
          estado: faltaTxt,
          clase: sinCarro && sinLog ? 's-peligro' : 's-org',
          mod: 'reuniones',
          sec: secReu
        });
      });

      if (itemsReu.length) {
        grupos.push({
          titulo: 'Reuniones · Sin carro o logística',
          icono: 'reunion',
          mod: 'reuniones',
          sec: secReu,
          items: itemsReu
        });
      }
    }

    return grupos;
  }

  function construirRecientes(d) {
    const App = A();
    const eventos = [];

    if (puedeVer('inventario')) {
      const secMov = secValida('inventario', ['movimientos', 'resumen', 'existencias']);
      const secCom = secValida('inventario', ['compras', 'resumen']);

      (Array.isArray(d.movimientos) ? d.movimientos : []).forEach(m => {
        const t = msDe(m.fecha);
        if (t == null) return;
        const cant = Math.abs(num(m.cantidad));
        const accion = m.motivo === 'traslado'
          ? (m.tipo === 'entrada' ? 'Traslado recibido' : 'Traslado enviado')
          : m.tipo === 'entrada'
            ? 'Entrada a bodega'
            : m.tipo === 'salida'
              ? 'Salida de bodega'
              : 'Ajuste de bodega';
        const signo = m.tipo === 'entrada' ? `+${cant}` : m.tipo === 'salida' ? `-${cant}` : `${num(m.cantidad) > 0 ? '+' : ''}${num(m.cantidad)}`;
        eventos.push({
          t,
          fecha: m.fecha,
          icono: 'caja',
          tono: m.tipo === 'entrada' ? 'disco' : m.tipo === 'salida' ? 'org' : 'listo',
          que: `${accion}: ${m.articulo || 'Artículo'} (${signo})`,
          quien: [m.por || m.persona || '', m.bodega || ''].filter(Boolean).join(' · '),
          mod: 'inventario',
          sec: secMov
        });
      });

      (Array.isArray(d.compras) ? d.compras : []).forEach(c => {
        const hist = Array.isArray(c.historial) ? c.historial.filter(x => x && typeof x === 'object') : [];
        const ult = hist.length ? hist[hist.length - 1] : null;
        const fecha = (ult && ult.fecha) || c.fechaCompra || c.fechaPedido || '';
        const t = msDe(fecha);
        if (t == null) return;
        const est = EST_CO[c.estado] ? EST_CO[c.estado][0] : 'Compra';
        const queNom = c.que || (Array.isArray(c.lineas) && c.lineas[0] && c.lineas[0].que) || 'Compra';
        eventos.push({
          t,
          fecha,
          icono: 'carrito',
          tono: c.estado === 'recibido' ? 'disco' : c.estado === 'sin-autorizar' ? 'peligro' : 'listo',
          que: `Compra (${est.toLowerCase()}): ${queNom}`,
          quien: (ult && ult.por) || c.recibioPor || c.autoriza || c.pide || '',
          mod: 'inventario',
          sec: secCom
        });
      });
    }

    if (puedeVer('equipos')) {
      const secAct = secValida('equipos', ['actas', 'equipos']);
      const eqPorId = new Map((Array.isArray(d.equipos) ? d.equipos : []).map(e => [e.id, e]));
      (Array.isArray(d.hojas) ? d.hojas : []).forEach(h => {
        const eqs = Array.isArray(h.equipos) ? h.equipos : [];
        const seriales = eqs.map(x => x && x.serial).filter(Boolean).slice(0, 2).join(', ');
        const fEnt = h.en || h.fecha || '';
        const tEnt = msDe(fEnt);
        if (tEnt != null) {
          eventos.push({
            t: tEnt,
            fecha: fEnt,
            icono: 'entrega',
            tono: 'listo',
            que: `Entrega de equipo a ${h.persona || 'persona'}${seriales ? ` (${seriales})` : ''}`,
            quien: [h.encargado || h.por || '', sedeDe(h)].filter(Boolean).join(' · '),
            mod: 'equipos',
            sec: secAct
          });
        }
        const devs = Array.isArray(h.devoluciones) ? h.devoluciones : [];
        devs.forEach(dev => {
          if (!dev || typeof dev !== 'object') return;
          const fDev = dev.en || dev.fecha || '';
          const tDev = msDe(fDev);
          if (tDev == null) return;
          const ids = Array.isArray(dev.equipos) ? dev.equipos : [];
          const serDev = ids.map(id => {
            const enActa = eqs.find(x => x && x.id === id);
            if (enActa && enActa.serial) return enActa.serial;
            const enEq = eqPorId.get(id);
            return enEq ? enEq.serial : '';
          }).filter(Boolean).slice(0, 2).join(', ');
          eventos.push({
            t: tDev,
            fecha: fDev,
            icono: 'devolucion',
            tono: 'disco',
            que: `Devolución de equipo de ${h.persona || 'persona'}${serDev ? ` (${serDev})` : ''}`,
            quien: [dev.recibio || h.encargado || h.por || '', sedeDe(h)].filter(Boolean).join(' · '),
            mod: 'equipos',
            sec: secAct
          });
        });
      });
    }

    if (puedeVer('vehiculos')) {
      const secCar = secValida('vehiculos', ['carros', 'resumen']);
      const secNov = secValida('vehiculos', ['novedades', 'carros']);
      const secTan = secValida('vehiculos', ['tanqueos', 'carros']);
      const vehPorId = new Map((Array.isArray(d.vehiculos) ? d.vehiculos : []).map(v => [v.id, v]));

      (Array.isArray(d.novedades) ? d.novedades : []).forEach(n => {
        const t = msDe(n.fecha);
        if (t == null) return;
        const v = vehPorId.get(n.vehiculoId);
        const placa = n.placa || (v && v.placa) || 'Carro';
        const tipoTxt = TIPO_NOV[n.tipo] || 'Novedad';
        eventos.push({
          t,
          fecha: n.fecha,
          icono: 'aviso',
          tono: n.revisada ? 'org' : 'peligro',
          que: `Novedad ${placa}: ${tipoTxt}${n.descripcion ? ' · ' + recorta(n.descripcion, 46) : ''}`,
          quien: [n.reporta || '', sedeDe(n)].filter(Boolean).join(' · '),
          mod: 'vehiculos',
          sec: secNov
        });
      });

      (Array.isArray(d.tanqueos) ? d.tanqueos : []).forEach(tk => {
        const t = msDe(tk.fecha);
        if (t == null) return;
        const v = vehPorId.get(tk.vehiculoId);
        const placa = tk.placa || (v && v.placa) || 'Carro';
        const val = num(tk.valor) > 0 && App.cop ? ` · ${App.cop(tk.valor)}` : '';
        eventos.push({
          t,
          fecha: tk.fecha,
          icono: 'gasolina',
          tono: 'listo',
          que: `Tanqueo ${placa}: ${galTxt(tk.galones)} gal${val}`,
          quien: [tk.por || '', sedeDe(tk)].filter(Boolean).join(' · '),
          mod: 'vehiculos',
          sec: secTan
        });
      });

      (Array.isArray(d.entregas) ? d.entregas : []).forEach(e => {
        const t = msDe(e.fecha);
        if (t == null) return;
        const v = vehPorId.get(e.vehiculoId);
        const placa = e.placa || (v && v.placa) || 'Carro';
        const verbo = e.tipo === 'llegada' ? 'Llegada' : 'Salida';
        const kmTxt = num(e.km) > 0 ? ` · ${num(e.km).toLocaleString('es-CO')} km` : '';
        eventos.push({
          t,
          fecha: e.fecha,
          icono: 'carro',
          tono: e.tipo === 'llegada' ? 'disco' : 'listo',
          que: `${verbo} ${placa}${kmTxt}`,
          quien: [e.conductor || e.por || '', sedeDe(e)].filter(Boolean).join(' · '),
          mod: 'vehiculos',
          sec: secCar
        });
      });
    }

    return eventos.sort((x, y) => y.t - x.t).slice(0, 10);
  }

  function algoCargando() {
    const App = A();
    if (!App || typeof App.cargando !== 'function') return false;
    const cols = [];
    if (puedeVer('inventario')) cols.push('articulos', 'disponibilidad', 'compras', 'movimientos');
    if (puedeVer('vehiculos')) cols.push('vehiculos', 'novedades', 'entregas', 'tanqueos');
    if (puedeVer('equipos')) cols.push('equipos', 'hojas', 'tareasEq');
    if (puedeVer('reuniones')) cols.push('reuniones', 'necesidades');
    return cols.some(c => App.cargando(c));
  }

  function enlazar(contenedor) {
    if (enlazados.has(contenedor)) return;
    enlazados.add(contenedor);
    contenedor.addEventListener('click', e => {
      const btn = e.target.closest && e.target.closest('[data-pan-mod]');
      if (!btn || !contenedor.contains(btn)) return;
      const mod = btn.dataset.panMod;
      const sec = btn.dataset.panSec || '';
      const App = A();
      if (mod && App && typeof App.irA === 'function') App.irA(mod, sec);
    });
  }

  function htmlGrupoAtencion(g) {
    const visibles = g.items.slice(0, 5);
    const total = g.items.length;
    const filas = visibles.map(it =>
      `<li><button type="button" class="pan-fila" data-pan-mod="${esH(it.mod)}" data-pan-sec="${esH(it.sec || '')}">` +
      `<span class="pan-fila-t"><b>${esH(it.nombre)}</b>${it.detalle ? `<span class="meta">${esH(it.detalle)}</span>` : ''}</span>` +
      `${pill(it.estado, it.clase)}` +
      `</button></li>`
    ).join('');
    return `<div class="card pan-grupo">` +
      `<div class="pan-grupo-cab">` +
      `<div class="pan-grupo-t"><span class="pan-mod-ico" aria-hidden="true">${ico(g.icono)}</span><h5>${esH(g.titulo)}</h5></div>` +
      `<button type="button" class="pan-ver" data-pan-mod="${esH(g.mod)}" data-pan-sec="${esH(g.sec || '')}" aria-label="${esH(`Ver todos (${total}) en ${g.titulo}`)}">Ver todos <span class="pan-num">(${total})</span></button>` +
      `</div>` +
      `<ul class="pan-lista">${filas}</ul>` +
      `</div>`;
  }

  function htmlReciente(ev) {
    const cuando = haceTexto(ev.fecha);
    const metaPartes = [ev.quien, cuando].filter(Boolean);
    return `<li><button type="button" class="pan-act" data-pan-mod="${esH(ev.mod)}" data-pan-sec="${esH(ev.sec || '')}">` +
      `<span class="pan-act-ico t-${esH(ev.tono || 'listo')}" aria-hidden="true">${ico(ev.icono)}</span>` +
      `<span class="pan-act-t"><b>${esH(ev.que)}</b>` +
      `${metaPartes.length ? `<span class="meta pan-act-meta">${ev.quien ? `<span>${esH(ev.quien)}</span>` : ''}${ev.quien && cuando ? '<span aria-hidden="true"> · </span>' : ''}${cuando ? `<span class="pan-cuando">${esH(cuando)}</span>` : ''}</span>` : ''}` +
      `</span></button></li>`;
  }

  function pintar(contenedor) {
    if (!contenedor) return;
    const App = A();
    const p = App && App.S ? App.S.persona : null;
    const modsVisibles = ['inventario', 'vehiculos', 'equipos', 'reuniones'].filter(puedeVer);
    if (!p || !ROLES_PANORAMA.includes(p.rol) || !modsVisibles.length) {
      contenedor.hidden = true;
      if (window.UI && UI.poner) UI.poner(contenedor, ''); else contenedor.innerHTML = '';
      return;
    }

    enlazar(contenedor);
    contenedor.hidden = false;

    const cabecera = `<div class="pan-cab"><h3 class="pan-titulo" id="panTitulo">Panorama</h3><p class="meta">Lo que necesita atención y lo último que pasó, por módulo</p></div>`;

    if (algoCargando()) {
      const esqLista = window.UI && UI.esqueleto ? UI.esqueleto(3, false, 'fila') : '';
      const htmlCarga = `<div class="pan">${cabecera}<div class="pan-cols"><div class="pan-col">${esqLista}</div><div class="pan-col">${esqLista}</div></div></div>`;
      if (window.UI && UI.poner) UI.poner(contenedor, htmlCarga); else contenedor.innerHTML = htmlCarga;
      return;
    }

    const d = App.S.datos || {};
    const grupos = construirAtencion(p, d);
    const recientes = construirRecientes(d);
    const totalAtencion = grupos.reduce((s, g) => s + g.items.length, 0);

    const htmlAtencion = grupos.length
      ? `<div class="pan-grupos">${grupos.map(htmlGrupoAtencion).join('')}</div>`
      : (window.UI && UI.vacio
        ? UI.vacio('checkCirculo', 'Todo al día', 'No hay pendientes urgentes en los módulos que ves.')
        : '<div class="card"><p class="meta">Todo al día.</p></div>');

    const htmlRecientes = recientes.length
      ? `<div class="card pan-recientes"><ul class="pan-act-lista">${recientes.map(htmlReciente).join('')}</ul></div>`
      : (window.UI && UI.vacio
        ? UI.vacio('historial', 'Sin movimientos recientes', 'Cuando haya movimientos, compras, entregas o viajes aparecen aquí.')
        : '<div class="card"><p class="meta">Sin movimientos recientes.</p></div>');

    const html = `<section class="pan" aria-labelledby="panTitulo">` +
      cabecera +
      `<div class="pan-cols">` +
      `<section class="pan-col" aria-labelledby="panAtencionT">` +
      `<div class="pan-col-cab"><h4 id="panAtencionT">Necesita atención</h4>${totalAtencion ? `<span class="pan-cnt pan-num">${totalAtencion}</span>` : ''}</div>` +
      htmlAtencion +
      `</section>` +
      `<section class="pan-col" aria-labelledby="panUltimoT">` +
      `<div class="pan-col-cab"><h4 id="panUltimoT">Lo último que pasó</h4>${recientes.length ? `<span class="pan-cnt pan-num">${recientes.length}</span>` : ''}</div>` +
      htmlRecientes +
      `</section>` +
      `</div>` +
      `</section>`;

    const cambio = window.UI && UI.poner ? UI.poner(contenedor, html) : (contenedor.innerHTML = html, true);
    if (cambio && window.UI && UI.contar) {
      const boxCifras = contenedor.querySelector('.pan-cifras');
      if (boxCifras) UI.contar(boxCifras);
    }
  }

  window.Panorama = Object.freeze({ pintar });
})();
