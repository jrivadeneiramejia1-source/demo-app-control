// Se comparte con los flujos de n8n. Las claves de enrutamiento no se cambian.
function mapaRetiros(filas, originales = new WeakMap()) {
  const ids = new Map(), correos = new Map();
  const email = c => correos.get(String(c || '').trim().toLowerCase());
  for (const r of filas) {
    if (r.id && r.alias) ids.set(r.id, r.alias);
    if (r.correo && r.alias) correos.set(r.correo.toLowerCase(), r.alias);
  }
  const campos = {
    pide: 'pide', autoriza: 'autoriza', autorizaJefe: 'autorizaJefe', compradaPor: 'compradaPor',
    revisadaPor: 'revisadaPor', coordinadorNombre: 'coordinador', responsableNombre: 'responsable',
    conductor: 'conductor', decidePor: 'decide', asignadoA: 'asignado', persona: 'persona',
    por: 'por', reporta: 'reporta', entrega: 'entrega', recibe: 'recibe', encargado: 'encargado',
    entregadaPor: 'entregadaPor', entregadoA: 'entregadoA', nombre: 'nombre'
  };
  function visible(d, col, primerPedido) {
    if (!d || (!ids.size && !correos.size) || typeof d !== 'object') return d;
    const buscar = k => ids.get(d[k + 'Uid']) || email(d[k + 'Correo']);
    const pedido = buscar('pide');
    let copia = d;
    function cambiar(k, valor) {
      if (!valor || valor === d[k]) return;
      if (copia === d) copia = { ...d };
      copia[k] = valor;
    }
    for (const k of Object.keys(campos)) {
      if (!d[k] || typeof d[k] !== 'string') continue;
      let alias = buscar(campos[k]) || email(d[k]);
      if (k === 'por') {
        alias ||= primerPedido || (col === 'reservas' && pedido) || ids.get(d.uid) || (col === 'historial' && email(d.correo));
        if (d.porRol === 'conductor') alias ||= buscar('conductor');
      }
      if (k === 'reporta' && d.reportaRol === 'conductor') alias ||= buscar('conductor');
      if (k === 'conductor' && d.responsableRol === 'conductor') alias ||= buscar('responsable');
      if (k === 'autorizaJefe' && !d.autoriza) alias ||= buscar('autoriza');
      if (k === 'nombre') alias ||= ids.get(d.uid) || email(d.correo) || email(d.autor);
      if (k === 'persona' && col === 'hojas') alias ||= email(d.correo);
      cambiar(k, alias);
    }
    // Un aviso antiguo puede incluir el nombre del emisor en texto libre.
    const emisor = ids.get(d.deUid);
    if (col === 'avisos' && emisor) {
      cambiar('titulo', 'Aviso de ' + emisor);
      cambiar('texto', 'Consulta el registro en el módulo correspondiente.');
    }
    for (const k of ['historial', 'devoluciones', 'items', 'lineas']) {
      if (!Array.isArray(d[k])) continue;
      const lista = d[k].map((h, i) => visible(h, k, i === 0 && /^Pidió /.test(h?.texto) && pedido));
      if (lista.some((h, i) => h !== d[k][i])) cambiar(k, lista);
    }
    if (copia !== d) originales.set(copia, d);
    return copia;
  }
  return { visible, email, original: d => originales.get(d) || d };
}

globalThis.mapaRetiros = mapaRetiros;
