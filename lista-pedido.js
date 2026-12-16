/* Lector local de listas de Excel y correo. No lee ni escribe en la app. */
export const MAX_LINEAS = 100;
const unidades = {
  unidad: 'unidades', unidades: 'unidades', ud: 'unidades', uds: 'unidades',
  par: 'pares', pares: 'pares', caja: 'cajas', cajas: 'cajas', resma: 'resmas',
  resmas: 'resmas', rollo: 'rollos', rollos: 'rollos', galon: 'galones',
  galones: 'galones', paquete: 'paquetes', paquetes: 'paquetes'
};
const normal = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const singular = w => w.length > 4 && w.endsWith('ces') ? w.slice(0, -3) + 'z'
  : w.endsWith('ones') || w.endsWith('ores') || w.endsWith('eles') || w.endsWith('siones') ? w.slice(0, -2)
    : w.length > 3 && /[aeiou]s$/.test(w) ? w.slice(0, -1) : w;
const palabras = s => [...new Set((normal(s).match(/[a-z0-9]+/g) || [])
  .filter(w => !['de', 'del', 'la', 'las', 'el', 'los', 'para'].includes(w)).map(singular))].sort();
const cantidadValida = n => Number.isSafeInteger(n) && n > 0 && n <= 99999;

export function leerRenglon(texto) {
  const fuente = texto.trim().replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/, '');
  const separador = fuente.includes('\t') ? /\t/ : fuente.includes(';') ? /;/ : /,/;
  const celdas = fuente.split(separador).map(s => s.trim());
  const esCantidad = s => /^\d+(?:[.,]0+)?$/.test(s);
  let nombre = fuente, cantidad = 1, explicita = false;
  if (celdas.length === 2 && celdas.filter(esCantidad).length === 1) {
    const i = celdas.findIndex(esCantidad);
    cantidad = Number(celdas[i].replace(',', '.'));
    nombre = celdas[1 - i];
    explicita = true;
  } else {
    const fin = fuente.match(/^(.+?)\s*(?:\s[x×]\s*(\d+)|:\s*(\d+)|\((\d+)\))\s*$/i);
    const inicio = fuente.match(/^(\d+)\s+(?!\d)(.+)$/);
    if (fin) {
      nombre = fin[1];
      cantidad = Number(fin[2] || fin[3] || fin[4]);
      explicita = true;
    } else if (inicio) {
      nombre = inicio[2];
      cantidad = Number(inicio[1]);
      explicita = true;
    }
  }
  const conUnidad = nombre.trim().match(/^(\S+)(?:\s+de)?\s+(.+)$/i);
  const unidad = conUnidad && Object.hasOwn(unidades, normal(conUnidad[1])) ? unidades[normal(conUnidad[1])] : '';
  if (unidad) nombre = conUnidad[2];
  return { texto: texto.trim(), nombre: nombre.trim(), cantidad: cantidadValida(cantidad) ? cantidad : 0, unidad, explicita };
}

export function buscarArticulo(linea, articulos) {
  const buscadas = palabras(linea.nombre);
  const opciones = articulos.map(articulo => {
    const nombre = normal(articulo.nombre);
    const [primera] = nombre.split(/\s+/);
    const claves = palabras(linea.unidad && unidades[primera] === linea.unidad
      ? nombre.slice(primera.length).replace(/^\s+de\s+/, '') : nombre);
    const iguales = buscadas.filter(p => claves.includes(p)).length;
    const numeros = buscadas.filter(p => /^\d+$/.test(p));
    return {
      articulo, puntos: numeros.some(p => !claves.includes(p)) ? 0
        : 2 * iguales / (buscadas.length + claves.length || 1)
    };
  }).sort((a, b) => b.puntos - a.puntos);
  const mejor = opciones[0];
  if (!mejor || mejor.puntos < 0.5) return { articulo: null, estado: 'ausente' };
  const seguro = mejor.puntos === 1 && opciones[1]?.puntos !== 1 && linea.explicita && linea.cantidad
    && (!linea.unidad || linea.unidad === mejor.articulo.unidad);
  return { articulo: mejor.articulo, estado: seguro ? 'lista' : 'revisar' };
}

export function leerLista(texto, articulos) {
  return texto.split(/\r?\n/).filter(t => t.trim() && !/^(?:cantidad\s*[\t;,]\s*(?:articulo|descripcion)|(?:articulo|descripcion)\s*[\t;,]\s*cantidad)$/i.test(normal(t.trim())))
    .map(t => { const l = leerRenglon(t); return { ...l, ...buscarArticulo(l, articulos) }; });
}
