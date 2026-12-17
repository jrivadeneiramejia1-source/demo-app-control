import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = {};
runInNewContext(readFileSync(new URL('../cuadre.js', import.meta.url), 'utf8'), { window });

const lineas = Array.from({ length: 6 }, () => ({ cantidad: 1, valor: 1000, bodega: 'Guamal' }));
const compra = { id: 'co-larga', que: 'Material de campo', estado: 'pedido', fechaPedido: '2026-12-17', lineas };
const revisar = (cambios, opts) => window.Cuadre.revisarInventario({
  compras: [{ ...compra, ...cambios }]
}, opts).problemas.filter(p => p.tipo === 'inv-compra-total');

assert.equal(revisar({ valorAprox: 6000 }).length, 0);
assert.equal(revisar({ valorAprox: 6000.1 }).length, 0);
assert.equal(revisar({ lineas: lineas.slice(0, 5), valorAprox: 4900 }).length, 0);
const diferencias = revisar({ valorAprox: 5900 }, { bodega: 'Guamal' });
assert.equal(diferencias.length, 1);
const [diferencia] = diferencias;
assert.equal(diferencia.gravedad, 'alta');
assert.equal(diferencia.abrir.tipo, 'compra');
assert.equal(diferencia.abrir.id, compra.id);
assert.match(diferencia.detalle, /Total declarado.*Suma de las líneas/);
assert.equal(revisar({ valorAprox: 6100 }).length, 1);
assert.equal(revisar({ valorAprox: 5900 }, { bodega: 'Bogotá' }).length, 0);
assert.equal(revisar({ valorAprox: 6000, lineas: [...lineas.slice(0, 5), { cantidad: 1, valor: 'inválido' }] }).length, 1);
console.log('Cuadre: 7 casos y enlace al detalle de la compra, todos bien.');
