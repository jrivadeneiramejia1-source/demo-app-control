import assert from 'node:assert/strict';
import { leerLista, leerRenglon } from '../lista-pedido.js';

const catalogo = [
  ['cm', 'Camisa talla M', 'unidades'], ['cl', 'Camisa talla L', 'unidades'],
  ['b38', 'Botas 38', 'pares'], ['b40', 'Botas 40', 'pares'],
  ['l', 'Lapicero', 'unidades'], ['n', 'Libreta', 'unidades'], ['g', 'Gorra de campo', 'unidades'],
  ['r', 'Repelente', 'unidades'], ['p', 'Resmas de papel carta', 'resmas'],
  ['c', 'Cinta aislante', 'rollos'], ['j', 'Jabón líquido', 'galones'],
  ['t', 'Tapabocas', 'cajas'], ['e', 'Extensión eléctrica 5 m', 'unidades']
].map(([id, nombre, unidad]) => ({ id, nombre, unidad }));

const correos = [
  ['5 camisas talla M', 5, 'cm'], ['botas 38 x2', 2, 'b38'], ['- lapiceros: 10', 10, 'l'],
  ['Libretas (3)', 3, 'n'], ['4 gorra campo', 4, 'g'], ['• 2 repelentes', 2, 'r'],
  ['Gorra de campo\t4', 4, 'g'], ['2\tCamisa talla L', 2, 'cl'],
  ['Camisa talla M;6', 6, 'cm'], ['8,Libreta', 8, 'n'], ['3,0\tRepelente', 3, 'r'],
  ['2 pares de botas 40', 2, 'b40'], ['Camisa M TALLA: 2', 2, 'cm'],
  ['1) Tapabocas (6)', 6, 't'], ['3 resmas de papel carta', 3, 'p'],
  ['2 rollos de cinta aislante', 2, 'c'], ['3 galones de jabón líquido', 3, 'j'],
  ['2 cajas de tapabocas', 2, 't'], ['1 galón de Jabón líquido', 1, 'j'],
  ['3 uds Camisa talla L', 3, 'cl'], ['1 unidad de libreta', 1, 'n'],
  ['3 extensiones eléctricas 5 m', 3, 'e'], ['2 LIQUIDO JABON', 2, 'j'],
  ['BOTAS 40 × 7', 7, 'b40'], ['5 CAMPO GORRAS', 5, 'g'],
  ['3 cintas aislantes', 3, 'c'], ['* 9 Libretas', 9, 'n'],
  ['3 tapabocas', 3, 't'], ['  2    repelente  ', 2, 'r']
];
for (const [texto, cantidad, id] of correos) {
  const [l] = leerLista(texto, catalogo);
  assert.equal(l.cantidad, cantidad, texto);
  assert.equal(l.articulo?.id, id, texto);
  assert.notEqual(l.estado, 'ausente', texto);
}
assert.equal(leerLista('Camisas\t8', catalogo)[0].estado, 'revisar');
assert.equal(leerLista('Libretas', catalogo)[0].estado, 'revisar');
assert.equal(leerLista('2 pares de libretas', catalogo)[0].estado, 'revisar');
assert.equal(leerLista('3 botas 39', catalogo)[0].estado, 'ausente');
assert.equal(leerLista('20 cables USB', catalogo)[0].estado, 'ausente');
assert.equal(leerRenglon('0 libretas').cantidad, 0);
assert.equal(leerRenglon('Libreta (100000)').cantidad, 0);
assert.equal(leerRenglon('1 caja de tapabocas').unidad, 'cajas');
assert.deepEqual(leerLista('Cantidad\tArtículo\r\n\r\n2\tLibreta', catalogo).map(l => l.estado), ['lista']);
assert.equal(leerLista('2 Libreta', [...catalogo, { id: 'n2', nombre: 'Libretas', unidad: 'unidades' }])[0].estado, 'revisar');
console.log('39 casos del lector de pedidos correctos.');
