/* reglas.mjs — Prueba las reglas de firestore.rules contra el emulador de Firestore (Firebase local, gratis).
   Se corre con:  npm run reglas   (el emulador arranca solo). Cada prueba usa una persona y dice si Firebase debe dejar o negar.
   Los datos son inventados. Las pruebas «de ataque» intentan lo prohibido y deben fallar. */
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, deleteField, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';

// Una persona de prueba por rol (del organigrama de la empresa). El rol va al principio del correo.
const CORREOS = {
  admin: 'admin.andrea.rincon@example.com', gerente: 'gerente.oscar.munoz@example.com', jefe: 'jefe.carolina.castillo@example.com', equipos: 'equipos.fabian.barbosa@example.com', soporte: 'soporte.angel.ortiz@example.com',
  compras: 'compras.fredy.torres@example.com', coordproyecto: 'coordproyecto.sara@example.com', coordcompras: 'coordcompras.mauricio.giraldo@example.com', asistente: 'asistente.andres.beltran@example.com', carros: 'carros.wilson.munoz@example.com', conductor: 'conductor.oscar.farfan@example.com',
  logistica: 'logistica.elkin.bruno@example.com', profesional: 'profesional.margaret.pulido@example.com', administrativo: 'administrativo.paola.martinez@example.com',
  colaborador: 'colaborador.yuliana.murcia@example.com', financiero: 'financiero.adriana.patino@example.com', consulta: 'consulta.revisor.fiscal@example.com'
};
// Estas pruebas usan la forma «demo» de las reglas: personas de prueba que se pueden apagar desde ajustesApp/seguridad y aviso de privacidad apagado
// (el de la prueba del aviso lo prende más abajo). La app real tiene las personas de prueba apagadas SIEMPRE y el aviso prendido, así que aquí se
// vuelven a poner como en la demo solo en memoria: el archivo firestore.rules no se toca.
const reglasArchivo = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
// K bloques de comparación extra, solo en el emulador. K=0 prueba las reglas sin relleno.
const K = Number(process.env.T7_K || 0);
if (!Number.isInteger(K) || K < 0 || K > 100) throw new Error('T7_K debe ser un entero de 0 a 100.');
const relleno = K ? ' && (' + Array(K).fill('request.auth.uid != null').join(' && ') + ')' : '';
const reglasDemo = reglasArchivo
  .replace('&& actualizaCompra();', '&& actualizaCompra()' + relleno + ';')
  .replace('&& retiroOk(uid);', '&& retiroOk(uid)' + relleno + ';')
  .replace('if creaCorreo();', 'if creaCorreo()' + relleno + ';')
  .replace(/function pruebasActivas\(\) \{\s*return false;\s*\}/, `function pruebasActivas() {
      return !exists(/databases/$(database)/documents/ajustesApp/seguridad)
        || get(/databases/$(database)/documents/ajustesApp/seguridad).data.get('personasPrueba', true) == true;
    }`)
  .replace(/function avisoPrivacidadActivo\(\) \{ return true; \}[^\n]*/, 'function avisoPrivacidadActivo() { return false; }');
const env = await initializeTestEnvironment({ projectId: 'demo-reglas', firestore: { rules: reglasDemo } });
let ok = 0; const fallas = [];
async function prueba(nombre, fn) {
  try { await fn(); ok++; console.log('  ok  ', nombre); }
  catch (e) { fallas.push(nombre); console.log('  FALLA', nombre, '\n        ', String(e.message || e).split('\n')[0].slice(0, 160)); }
}
const sembrar = fn => env.withSecurityRulesDisabled(async c => fn(c.firestore()));
const limpiar = () => env.clearFirestore();
const lote = (db, escribir) => { const b = writeBatch(db); escribir(b); return b.commit(); };
const existenciaDe = ({ cantidad, nombre = 'Guantes', categoria = 'EPP', unidad = 'pares', codigo = '', bodega = 'Riohacha' }) =>
  ({ ...disponibleDe({ cantidad, nombre, categoria, unidad, codigo, bodega }), cantidad });
const disponibleDe = ({ cantidad, nombre, categoria, unidad, codigo, bodega }) => ({ nombre, categoria, unidad, codigo, bodega, hay: cantidad > 0 });
const ponerExistencia = (b, db, id, datos) => b.set(doc(db, 'existenciasProyecto', id), existenciaDe(datos));
const crearArticulo = (db, id, datos) => lote(db, b => {
  b.set(doc(db, 'articulos', id), datos);
  ponerExistencia(b, db, id, { categoria: '', unidad: '', ...datos });
});

/** Persona de prueba (clave pública): se reconoce por el correo. */
const prueba_ = rol => env.authenticatedContext('uid-' + rol, { email: CORREOS[rol], email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
/** Cuenta propia: su perfil dice el rol. */
async function cuenta(uid, rol, extra = {}) {
  await sembrar(db => setDoc(doc(db, 'usuarios', uid), Object.assign({ nombre: 'Persona ' + uid, correo: uid + '@correo-inventado.test', rol, codigo: 'X', activo: true, en: '2026-11-20' }, extra)));
  return env.authenticatedContext(uid, { email: uid + '@correo-inventado.test', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
}
const anonimo = () => env.unauthenticatedContext().firestore();

const compra = (o = {}) => Object.assign({ que: 'Botas', cantidad: 2, unidad: 'pares', categoria: 'EPP', valorAprox: 100000, paraQue: 'Campo', pide: 'Persona Uno', pideRol: 'logistica', autoriza: '',
  estado: 'pedido', proveedor: '', valorReal: 0, fechaPedido: '2026-11-20', fechaCompra: '', entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false, historial: [] }, o);
/** Una compra nueva como la crea la app: con el correo de quien la pide y la hora del servidor. quien: un rol de prueba o un correo. */
const nueva = (quien, o = {}) => compra(Object.assign({ pideCorreo: quien.includes('@') ? quien : CORREOS[quien], creadoEn: serverTimestamp() }, o));
/** Historiales de una, dos o tres líneas (cada paso agrega una: nunca se borra ni se cambia lo anterior). */
const hist = n => Array.from({ length: n }, (_, i) => ({ fecha: '2026-11-20T10:0' + i + ':00Z', texto: 'Paso ' + (i + 1), por: 'Alguien' }));
const H1 = hist(1), H2 = hist(2), H3 = hist(3);
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
/** Revisión antes de salir con los 4 puntos críticos en «Bien» (sin eso, una salida no pasa). */
const REV_OK = { frenos: true, llantas: true, luces: true, direccion: true };
const correoCuenta = uid => uid + '@correo-inventado.test';

console.log('Lectura');
await limpiar(); await sembrar(db => setDoc(doc(db, 'articulos', 'ar-1'), { nombre: 'Guantes', cantidad: 3 }));
await prueba('sin sesión no lee nada', () => assertFails(getDoc(doc(anonimo(), 'articulos', 'ar-1'))));
await prueba('cuenta propia sin perfil no lee nada', () => assertFails(getDoc(doc(env.authenticatedContext('sin-perfil', { email: 'x@correo-inventado.test', email_verified: true }).firestore(), 'articulos', 'ar-1'))));
await prueba('cuenta con el acceso pausado no lee nada', async () => assertFails(getDoc(doc(await cuenta('pausada', 'compras', { activo: false }), 'articulos', 'ar-1'))));
await prueba('Bodega (persona de prueba) lee los artículos; quien solo pide material no (lee «disponibilidad»)', async () => { await assertSucceeds(getDoc(doc(prueba_('asistente'), 'articulos', 'ar-1'))); await assertFails(getDoc(doc(prueba_('logistica'), 'articulos', 'ar-1'))); });
await prueba('ajustes no se leen ni se escriben', async () => { const db = prueba_('jefe'); await assertFails(getDoc(doc(db, 'ajustes', 'buzon'))); await assertFails(setDoc(doc(db, 'ajustes', 'buzon'), { uid: 'x' })); });

console.log('Bodega');
await limpiar();
await prueba('el Conductor no crea artículos', () => assertFails(setDoc(doc(prueba_('conductor'), 'articulos', 'ar-9'), { nombre: 'X', cantidad: 1 })));
await prueba('Bodega no deja la cantidad en negativo', () => assertFails(setDoc(doc(prueba_('asistente'), 'articulos', 'ar-9'), { nombre: 'X', cantidad: -1 })));
await prueba('Bodega crea un artículo con cantidad válida (empieza en 0; con más, trae su movimiento: ver paso 6)', () => assertSucceeds(crearArticulo(prueba_('asistente'), 'ar-9', { nombre: 'X', cantidad: 0, bodega: 'Riohacha' })));

console.log('Compras');
await limpiar();
await prueba('quien puede pedir compras (Bodega) la crea a su nombre; quien solo pide material no', async () => { await assertSucceeds(setDoc(doc(prueba_('asistente'), 'compras', 'co-1'), nueva('asistente', { pideRol: 'asistente' }))); await assertFails(setDoc(doc(prueba_('logistica'), 'compras', 'co-x'), nueva('logistica'))); });
await prueba('nadie pide a nombre de otro rol', () => assertFails(setDoc(doc(prueba_('asistente'), 'compras', 'co-2'), nueva('asistente', { pideRol: 'jefe' }))));
await prueba('quien pide no se la autoriza solo', () => assertFails(updateDoc(doc(prueba_('logistica'), 'compras', 'co-1'), { autorizaCorreo: CORREOS.logistica, estado: 'autorizado', autoriza: 'Persona Uno' })));
await prueba('Compras no autoriza (solo compra lo autorizado)', () => assertFails(updateDoc(doc(prueba_('compras'), 'compras', 'co-1'), { autorizaCorreo: CORREOS.compras, estado: 'autorizado', autoriza: 'Luis' })));
await prueba('Compras no compra algo que nadie autorizó', () => assertFails(updateDoc(doc(prueba_('compras'), 'compras', 'co-1'), { estado: 'comprado', proveedor: 'X', valorReal: 100000, fechaCompra: '2026-11-20', factura: '', historial: H1 })));
await prueba('la Coordinadora de compras autoriza la compra de otro', () => assertSucceeds(updateDoc(doc(prueba_('coordcompras'), 'compras', 'co-1'), { autorizaCorreo: CORREOS.coordcompras, estado: 'autorizado', autoriza: 'Ana Pérez', historial: H1 })));
await prueba('Compras: lo pagado no pasa de lo autorizado', async () => {
  await sembrar(async db => { for (const i of [1, 2, 3, 4]) await setDoc(doc(db, 'compras', 'co-vr' + i), compra({ estado: 'autorizado', valorAprox: 1000000 })); });
  const cmp = await cuenta('vrCom', 'compras'), paga = v => ({ estado: 'comprado', proveedor: 'X', valorReal: v, fechaCompra: '2026-11-25', factura: '', compradaPorCorreo: correoCuenta('vrCom'), historial: H1 });
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-vr1'), paga(50000000)));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-vr1'), paga(1500001)));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-vr1'), paga(-100)));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-vr1'), paga('mucho')));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-vr2'), paga(1000001)));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-vr3'), paga(1500000)));
  await assertSucceeds(updateDoc(doc(cmp, 'compras', 'co-vr4'), paga(900000))); });
await prueba('Compras: cada línea del pedido lleva un valor que es número de 0 en adelante (no se compensan unas con otras)', async () => {
  const db = await cuenta('lnNeg', 'asistente'), l = v => ({ que: 'Algo', cantidad: 1, valor: v });
  await assertFails(setDoc(doc(db, 'compras', 'ln-1'), nueva(correoCuenta('lnNeg'), { pideRol: 'asistente', pideUid: 'lnNeg', valorAprox: 1000, lineas: [l(10000000), l(-9999000)] })));
  await assertFails(setDoc(doc(db, 'compras', 'ln-2'), nueva(correoCuenta('lnNeg'), { pideRol: 'asistente', pideUid: 'lnNeg', valorAprox: 1000, lineas: [l('mil')] })));
  await assertSucceeds(setDoc(doc(db, 'compras', 'ln-3'), nueva(correoCuenta('lnNeg'), { pideRol: 'asistente', pideUid: 'lnNeg', valorAprox: 1000, lineas: [l(400), l(600)] }))); });
await prueba('Compras largas: el total cubre cada una de las primeras cinco líneas', async () => {
  const uid = 'largaBod', db = await cuenta(uid, 'asistente');
  const lineas = [100, 100, 100, 100, 500, 100].map(valor => ({ que: 'Material', cantidad: 1, valor }));
  const datos = nueva(correoCuenta(uid), { pideRol: 'asistente', pideUid: uid, lineas });
  await assertFails(setDoc(doc(db, 'compras', 'larga-1'), { ...datos, valorAprox: 499 }));
  await assertSucceeds(setDoc(doc(db, 'compras', 'larga-2'), { ...datos, valorAprox: 1000 }));
});
await prueba('Pagos: el valor autorizado es el máximo incluso con firma del Gerente', async () => {
  const uid = 'pagoCom', db = await cuenta(uid, 'compras');
  await sembrar(async d => {
    await setDoc(doc(d, 'ajustesApp', 'compras'), { montoGerente: 5000000 });
    await setDoc(doc(d, 'compras', 'pago-coord'), compra({ estado: 'autorizado', valorAprox: 4800000, autorizaCorreo: CORREOS.coordcompras }));
    await setDoc(doc(d, 'compras', 'pago-ger'), compra({ estado: 'autorizado', valorAprox: 6000000, autorizaCorreo: CORREOS.gerente }));
  });
  const pagar = (id, valorReal) => updateDoc(doc(db, 'compras', id), {
    estado: 'comprado', proveedor: 'Ferretería', valorReal, fechaCompra: '2026-12-17', factura: '', compradaPorCorreo: correoCuenta(uid), historial: H1
  });
  await assertFails(pagar('pago-coord', 5200000));
  await assertSucceeds(pagar('pago-coord', 4800000));
  await assertFails(pagar('pago-ger', 9100000));
  await assertSucceeds(pagar('pago-ger', 6000000));
});
await prueba('Compras compra lo autorizado', () => assertSucceeds(updateDoc(doc(prueba_('compras'), 'compras', 'co-1'), { estado: 'comprado', proveedor: 'Ferretería', valorReal: 100000, fechaCompra: '2026-11-20', factura: '', compradaPorCorreo: CORREOS.compras, historial: H2 })));
await prueba('Compras no cambia lo autorizado (la cantidad)', async () => { await sembrar(db => setDoc(doc(db, 'compras', 'co-3'), compra({ estado: 'autorizado' })));
  await assertFails(updateDoc(doc(prueba_('compras'), 'compras', 'co-3'), { estado: 'comprado', cantidad: 99, proveedor: 'X', valorReal: 1, fechaCompra: '2026-11-20', factura: '', historial: H1 })); });
await prueba('Bodega recibe lo comprado', () => assertSucceeds(updateDoc(doc(prueba_('asistente'), 'compras', 'co-1'), { estado: 'recibido', entregadoA: 'Sofía', historial: H3 })));
await prueba('la Coordinadora (cuenta propia) no autoriza una compra que pidió ella', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'co-4b'), compra({ pideRol: 'coordcompras', pide: 'Coordinadora', pideCorreo: correoCuenta('coord1') })));
  await assertFails(updateDoc(doc(await cuenta('coord1', 'coordcompras'), 'compras', 'co-4b'), { autorizaCorreo: correoCuenta('coord1'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });
await prueba('la Jefe (cuenta propia) sí autoriza la compra de otro', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'co-6-j'), compra()));
  await assertSucceeds(updateDoc(doc(await cuenta('jefa3', 'jefe'), 'compras', 'co-6-j'), { autorizaCorreo: correoCuenta('jefa3'), estado: 'autorizado', autoriza: 'Jefa', historial: H1 })); });
await prueba('la Coordinadora (cuenta propia) autoriza la compra de otro', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'co-6'), compra()));
  await assertSucceeds(updateDoc(doc(await cuenta('coord3', 'coordcompras'), 'compras', 'co-6'), { autorizaCorreo: correoCuenta('coord3'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });
await prueba('el Gerente general (de prueba) puede decidir también lo que pidió la Jefe', async () => { await sembrar(db => setDoc(doc(db, 'compras', 'co-4'), compra({ pideRol: 'jefe', pide: 'Jefa' })));
  await assertSucceeds(updateDoc(doc(prueba_('gerente'), 'compras', 'co-4'), { autorizaCorreo: CORREOS.gerente, estado: 'autorizado', autoriza: 'Ricardo', historial: H1 })); });
await prueba('el Gerente no cambia el valor al autorizar', async () => { await sembrar(db => setDoc(doc(db, 'compras', 'co-5'), compra({ pideRol: 'jefe', pide: 'Jefa' })));
  await assertFails(updateDoc(doc(prueba_('gerente'), 'compras', 'co-5'), { autorizaCorreo: CORREOS.gerente, estado: 'autorizado', autoriza: 'Ricardo', valorAprox: 1 })); });

console.log('Personas y códigos');
await limpiar();
await prueba('Clave temporal: perfil propio disponible y datos de trabajo bloqueados hasta terminar', async () => {
  const uid = 'clavePendiente', db = await cuenta(uid, 'jefe', { debeCambiarClave: true });
  const otra = await cuenta('claveSinCampo', 'jefe');
  const trabajo = ['articulos', 'compras', 'equipos'];
  await sembrar(async d => {
    for (const col of trabajo) await setDoc(doc(d, col, 'clave'), { nombre: 'Prueba' });
  });
  for (const col of trabajo) await assertFails(getDoc(doc(db, col, 'clave')));
  await assertSucceeds(getDoc(doc(db, 'usuarios', uid)));
  await assertFails(updateDoc(doc(otra, 'usuarios', uid), { debeCambiarClave: false }));
  await assertSucceeds(updateDoc(doc(db, 'usuarios', uid), { debeCambiarClave: false }));
  for (const col of trabajo) {
    await assertSucceeds(getDoc(doc(db, col, 'clave')));
    await assertSucceeds(getDoc(doc(otra, col, 'clave')));
  }
});
await prueba('nadie escoge un rol alto sin un código que exista', async () => {
  const db = env.authenticatedContext('nuevo1', { email: 'nuevo1@correo-inventado.test', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
  await assertFails(setDoc(doc(db, 'usuarios', 'nuevo1'), { nombre: 'Nuevo Uno', correo: 'nuevo1@correo-inventado.test', rol: 'gerente', codigo: 'GER-AAAA-BBBB', activo: true, en: '2026-11-20' })); });
await prueba('con un código válido de su rol, la persona crea su perfil', async () => {
  await sembrar(db => setDoc(doc(db, 'codigos', 'BOD-AAAA-BBBB'), { rol: 'asistente', activo: true, por: 'Jefa', en: '2026-11-20' }));
  const db = env.authenticatedContext('nuevo2', { email: 'nuevo2@correo-inventado.test', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
  await assertSucceeds(setDoc(doc(db, 'usuarios', 'nuevo2'), { nombre: 'Nuevo Dos', correo: 'nuevo2@correo-inventado.test', rol: 'asistente', codigo: 'BOD-AAAA-BBBB', activo: true, en: '2026-11-20' })); });
await prueba('nadie se cambia a sí mismo el rol', async () => assertFails(updateDoc(doc(await cuenta('jefa2', 'jefe'), 'usuarios', 'jefa2'), { rol: 'gerente' })));
await prueba('la persona de bodega no se da permisos extra', async () => assertFails(updateDoc(doc(await cuenta('bod1', 'asistente'), 'usuarios', 'bod1'), { extras: ['compra'] })));
await prueba('las personas de prueba no listan las cuentas', () => assertFails(getDocs(collection(prueba_('jefe'), 'usuarios'))));


console.log('Quién puede leer cada módulo (A1)');
await limpiar();
await sembrar(async db => { await setDoc(doc(db, 'equipos', 'eq-1'), { serial: 'ABC', estado: 'bodega', historial: [] }); await setDoc(doc(db, 'hojas', 'ac1'), { numero: 1 });
  await setDoc(doc(db, 'vehiculos', 've-1'), { placa: 'AAA111', km: 10, conductorCorreo: 'conductor.oscar.farfan@example.com' }); await setDoc(doc(db, 'novedades', 'no-1'), { placa: 'AAA111', conductorCorreo: 'conductor.oscar.farfan@example.com' }); await setDoc(doc(db, 'reuniones', 're-1'), { titulo: 'X' }); });
const lee = (rol, col, id) => getDoc(doc(prueba_(rol), col, id));
await prueba('el Conductor no lee Equipos', () => assertFails(lee('conductor', 'equipos', 'eq-1')));
await prueba('Compras no lee las actas', () => assertFails(lee('compras', 'hojas', 'ac1')));
await prueba('Logística no lee Vehículos ni novedades', async () => { await assertFails(lee('logistica', 'vehiculos', 've-1')); await assertFails(lee('logistica', 'novedades', 'no-1')); });
await prueba('El Encargado de equipos no lee las reuniones', () => assertFails(lee('equipos', 'reuniones', 're-1')));
await prueba('el Gerente lee Equipos (solo ver)', () => assertSucceeds(lee('gerente', 'equipos', 'eq-1')));
await prueba('el Conductor lee Vehículos (el carro que tiene asignado)', () => assertSucceeds(lee('conductor', 'vehiculos', 've-1')));
await prueba('el Encargado de equipos lee Equipos', () => assertSucceeds(lee('equipos', 'equipos', 'eq-1')));

console.log('Permisos por persona (A2)');
const equipoNuevo = { serial: 'SER1', estado: 'bodega', sede: 'Bogotá', historial: [{ fecha: '2026-11-20', texto: 'Creado', por: 'X' }] };
await prueba('Bodega con «Equipos: solo ver» lee pero no cambia nada', async () => {
  const db = await cuenta('bod2', 'asistente', { permisos: { equipos: 'ver' } });
  await assertSucceeds(getDoc(doc(db, 'equipos', 'eq-1'))); await assertFails(setDoc(doc(db, 'equipos', 'eq-nuevo1'), equipoNuevo)); });
await prueba('Bodega sin ese permiso no lee Equipos', async () => assertFails(getDoc(doc(await cuenta('bod3', 'asistente'), 'equipos', 'eq-1'))));
await prueba('Pedir material con «Equipos: encargado» sí crea equipos', async () => assertSucceeds(setDoc(doc(await cuenta('prof1', 'profesional', { permisos: { equipos: 'encargado' } }), 'equipos', 'eq-nuevo2'), equipoNuevo)));
await prueba('Bodega con «Inventario: solo ver» no crea artículos', async () => assertFails(setDoc(doc(await cuenta('bod4', 'asistente', { permisos: { inventario: 'ver' } }), 'articulos', 'ar-77'), { nombre: 'X', cantidad: 1 })));
await prueba('Conductor con «Inventario: bodega» sí crea artículos', async () => assertSucceeds(crearArticulo(await cuenta('con1', 'conductor', { permisos: { inventario: 'bodega' } }), 'ar-78', { nombre: 'X', cantidad: 0, bodega: 'Guamal' })));
await prueba('«Sin acceso» a Inventario quita hasta la lectura', async () => assertFails(getDoc(doc(await cuenta('bod5', 'asistente', { permisos: { inventario: 'no' } }), 'articulos', 'ar-9'))));
await prueba('Persona con Reuniones «solo ver» no cambia una tarea', async () => {
  await sembrar(db => setDoc(doc(db, 'necesidades', 'ne-1'), { tipo: 'viaje', responsableRol: 'conductor', estado: 'pendiente', reunionId: 're-1' }));
  const db = await cuenta('con2', 'conductor', { permisos: { reuniones: 'ver' } });
  await assertSucceeds(getDoc(doc(db, 'necesidades', 'ne-1'))); await assertFails(updateDoc(doc(db, 'necesidades', 'ne-1'), { estado: 'listo' })); });

console.log('Quién maneja a las personas (A1)');
await limpiar();
await prueba('el Gerente y la Jefe (cuentas propias) no listan las personas; el Administrador de prueba tampoco', async () => {
  await assertFails(getDocs(collection(await cuenta('ger1', 'gerente'), 'usuarios')));
  await assertFails(getDocs(collection(await cuenta('jef1', 'jefe'), 'usuarios')));
  await assertFails(getDocs(collection(prueba_('admin'), 'usuarios'))); });
await prueba('el Administrador (cuenta propia) lista las personas', async () => assertSucceeds(getDocs(collection(await cuenta('adm1', 'admin'), 'usuarios'))));
await prueba('el Administrador cambia el nivel de una persona; la Jefe ya no', async () => { const a = await cuenta('adm2', 'admin'), j = await cuenta('jef2', 'jefe'); await cuenta('bod6', 'asistente');
  await assertFails(updateDoc(doc(j, 'usuarios', 'bod6'), { permisos: { equipos: 'ver' } }));
  await assertSucceeds(updateDoc(doc(a, 'usuarios', 'bod6'), { permisos: { equipos: 'ver' } })); });
await prueba('el Administrador no da un nivel que no existe ni «jefe»', async () => { const a = await cuenta('adm3', 'admin'); await cuenta('bod7', 'asistente');
  await assertFails(updateDoc(doc(a, 'usuarios', 'bod7'), { permisos: { equipos: 'jefe' } })); await assertFails(updateDoc(doc(a, 'usuarios', 'bod7'), { permisos: { equipos: 'inventado' } }));
  await assertFails(updateDoc(doc(a, 'usuarios', 'bod7'), { permisos: { otro: 'ver' } })); });
await prueba('el Administrador no pausa ni cambia a una Jefe ni a otro Administrador', async () => { const a = await cuenta('adm4', 'admin'); await cuenta('jef5', 'jefe'); await cuenta('adm5', 'admin');
  await assertFails(updateDoc(doc(a, 'usuarios', 'jef5'), { activo: false })); await assertFails(updateDoc(doc(a, 'usuarios', 'jef5'), { rol: 'asistente' }));
  await assertFails(updateDoc(doc(a, 'usuarios', 'adm5'), { activo: false })); await assertFails(updateDoc(doc(a, 'usuarios', 'adm5'), { rol: 'asistente' })); });
await prueba('el Administrador no pausa ni cambia al Gerente', async () => { const a = await cuenta('adm6', 'admin'); await cuenta('ger2', 'gerente');
  await assertFails(updateDoc(doc(a, 'usuarios', 'ger2'), { activo: false })); });
await prueba('el Administrador no se sube ni se da permisos a sí mismo', async () => assertFails(updateDoc(doc(await cuenta('adm7', 'admin'), 'usuarios', 'adm7'), { permisos: { equipos: 'encargado' } })));
await prueba('el Administrador pausa a una persona de bodega', async () => { const a = await cuenta('adm8', 'admin'); await cuenta('bod8', 'asistente'); await assertSucceeds(updateDoc(doc(a, 'usuarios', 'bod8'), { activo: false })); });
await prueba('una cuenta con el correo sin confirmar no entra', async () => {
  await sembrar(db => setDoc(doc(db, 'usuarios', 'sinconf'), { nombre: 'Sin Confirmar', correo: 'sinconf@correo-inventado.test', rol: 'asistente', codigo: 'X', activo: true, en: '2026-11-20' }));
  await assertFails(getDoc(doc(env.authenticatedContext('sinconf', { email: 'sinconf@correo-inventado.test', email_verified: false }).firestore(), 'articulos', 'ar-9'))); });


console.log('Compras: monto del Gerente general y dos pasos (B)');
await limpiar();
const conCuenta = async (uid, rol, extra) => cuenta(uid, rol, extra);
const jefe1 = await conCuenta('jefM', 'jefe'), coord1 = await conCuenta('coordM', 'coordcompras'), ger1 = await conCuenta('gerM', 'gerente', { extras: ['general'] }), gerNo = await conCuenta('gerN', 'gerente');
await sembrar(async db => { await setDoc(doc(db, 'compras', 'g1'), compra({ valorAprox: 6000000 })); await setDoc(doc(db, 'compras', 'g2'), compra({ valorAprox: 100000 }));
  await setDoc(doc(db, 'compras', 'g3'), compra({ valorAprox: 6000000 })); await setDoc(doc(db, 'compras', 'g4'), compra({ valorAprox: 100000, pideRol: 'coordcompras', pide: 'Coordinadora' })); });
await prueba('una compra de más de 5 millones no la autoriza la Coordinadora sola', () => assertFails(updateDoc(doc(coord1, 'compras', 'g1'), { autorizaCorreo: correoCuenta('coordM'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })));
await prueba('una compra grande pasa de la Coordinadora al Gerente general («por-gerente»)', () => assertSucceeds(updateDoc(doc(coord1, 'compras', 'g1'), { autorizaCorreo: correoCuenta('coordM'), estado: 'por-gerente', autorizaJefe: 'Coordinadora', historial: H1 })));
await prueba('una compra chica no necesita al Gerente', async () => { await assertFails(updateDoc(doc(coord1, 'compras', 'g2'), { autorizaCorreo: correoCuenta('coordM'), estado: 'por-gerente', autorizaJefe: 'Coordinadora', historial: H1 }));
  await assertSucceeds(updateDoc(doc(coord1, 'compras', 'g2'), { autorizaCorreo: correoCuenta('coordM'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });
await prueba('justo 5.000.000 todavía no necesita al Gerente (el Gerente decide solo las de MÁS de 5 millones)', async () => { await sembrar(db => setDoc(doc(db, 'compras', 'g11'), compra({ valorAprox: 5000000 })));
  await assertFails(updateDoc(doc(coord1, 'compras', 'g11'), { autorizaCorreo: correoCuenta('coordM'), estado: 'por-gerente', autorizaJefe: 'Coordinadora', historial: H1 }));
  await assertSucceeds(updateDoc(doc(coord1, 'compras', 'g11'), { autorizaCorreo: correoCuenta('coordM'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });
await prueba('la Coordinadora sí puede rechazar una compra grande', () => assertSucceeds(updateDoc(doc(coord1, 'compras', 'g3'), { autorizaCorreo: correoCuenta('coordM'), estado: 'rechazado', motivoRechazo: 'Muy cara', autoriza: 'Coordinadora', historial: H1 })));
await prueba('el Gerente general autoriza lo que le pasó la Coordinadora', () => assertSucceeds(updateDoc(doc(ger1, 'compras', 'g1'), { autorizaCorreo: correoCuenta('gerM'), estado: 'autorizado', autoriza: 'Gerente general', historial: H2 })));
await prueba('un Gerente que no es general no autoriza ni rechaza nada (ni lo que pasó la Coordinadora, ni un pedido)', async () => {
  await sembrar(async db => { await setDoc(doc(db, 'compras', 'g12'), compra({ estado: 'por-gerente', valorAprox: 6000000 })); await setDoc(doc(db, 'compras', 'g13'), compra({ valorAprox: 2000000 })); });
  for (const id of ['g12', 'g13']) { await assertFails(updateDoc(doc(gerNo, 'compras', id), { autorizaCorreo: correoCuenta('gerN'), estado: 'autorizado', autoriza: 'Gerente', historial: H2 }));
    await assertFails(updateDoc(doc(gerNo, 'compras', id), { autorizaCorreo: correoCuenta('gerN'), estado: 'rechazado', motivoRechazo: 'No', autoriza: 'Gerente', historial: H2 })); } });
await prueba('Jefe decide hasta el límite, escala por encima y no decide lo suyo. Compras no firma', async () => {
  await sembrar(async db => {
    for (const id of ['tope','alto','propia','rechazo']) await setDoc(doc(db, 'compras', id),
      compra({ valorAprox: id === 'alto' ? 5000001 : 5000000, pideCorreo: id === 'propia' ? correoCuenta('jefM') : CORREOS.asistente }));
  });
  const firma = { autorizaCorreo: correoCuenta('jefM'), estado: 'autorizado', autoriza: 'Jefa', historial: H1 };
  const decidir = (id, estado = 'autorizado') => updateDoc(doc(jefe1, 'compras', id), { ...firma, estado });
  await assertFails(updateDoc(doc(prueba_('compras'), 'compras', 'tope'), { ...firma, autorizaCorreo: CORREOS.compras }));
  await assertFails(decidir('propia'));
  await assertFails(decidir('alto'));
  await assertSucceeds(decidir('alto', 'por-gerente'));
  await assertSucceeds(decidir('tope'));
  await assertSucceeds(decidir('rechazo', 'rechazado'));
});
await prueba('Dos generales deciden al tiempo y solo queda una decisión', async () => {
  const otro = await cuenta('gerT7', 'gerente', { extras: ['general'] });
  const resultados = await Promise.allSettled([[ger1,'gerM','autorizado'],[otro,'gerT7','rechazado']].map(([db,uid,estado]) =>
    updateDoc(doc(db,'compras','alto'), { estado, autorizaCorreo: correoCuenta(uid), autoriza: uid, historial: H2 })));
  if (resultados.filter(x => x.status === 'fulfilled').length !== 1 || resultados.find(x => x.status === 'rejected').reason.code !== 'permission-denied')
    throw new Error('Se esperaba una sola decisión y un rechazo de permisos');
});
await prueba('el Gerente general decide cualquier pedido sin esperar a la Coordinadora (también uno grande)', async () => {
  await sembrar(async db => { await setDoc(doc(db, 'compras', 'g15'), compra({ valorAprox: 2000000 })); await setDoc(doc(db, 'compras', 'g16'), compra({ valorAprox: 6000000 })); });
  for (const id of ['g15', 'g16']) await assertSucceeds(updateDoc(doc(ger1, 'compras', id), { autorizaCorreo: correoCuenta('gerM'), estado: 'autorizado', autoriza: 'Gerente general', historial: H1 })); });
await prueba('Compras no compra una que está «por-gerente»', async () => { await sembrar(db => setDoc(doc(db, 'compras', 'g6'), compra({ estado: 'por-gerente' })));
  await assertFails(updateDoc(doc(prueba_('compras'), 'compras', 'g6'), { estado: 'comprado', proveedor: 'X', valorReal: 1, fechaCompra: '2026-11-20', factura: '', historial: H1 })); });
await prueba('lo que pide la Coordinadora lo decide siempre el Gerente general, aunque sea barato (ni ella, ni la Jefe, ni otro Gerente)', async () => {
  await assertFails(updateDoc(doc(coord1, 'compras', 'g4'), { autorizaCorreo: correoCuenta('coordM'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 }));
  await assertFails(updateDoc(doc(jefe1, 'compras', 'g4'), { autorizaCorreo: correoCuenta('jefM'), estado: 'autorizado', autoriza: 'Jefa', historial: H1 }));
  await assertFails(updateDoc(doc(gerNo, 'compras', 'g4'), { autorizaCorreo: correoCuenta('gerN'), estado: 'autorizado', autoriza: 'Gerente', historial: H1 }));
  await assertSucceeds(updateDoc(doc(ger1, 'compras', 'g4'), { autorizaCorreo: correoCuenta('gerM'), estado: 'autorizado', autoriza: 'Gerente general', historial: H1 })); });
await prueba('la Jefe no cambia el valor de una compra ya autorizada', () => assertFails(updateDoc(doc(jefe1, 'compras', 'g2'), { valorAprox: 1 })));
await prueba('la Jefe no borra compras', () => assertFails(deleteDoc(doc(jefe1, 'compras', 'g2'))));
await prueba('el Gerente general pide una compra y nace autorizada (con su correo); los demás Gerentes no', async () => {
  const gen = (uid, o = {}) => nueva(correoCuenta(uid), Object.assign({ pide: 'Gerente', pideRol: 'gerente', pideUid: uid }, o));
  await assertSucceeds(setDoc(doc(ger1, 'compras', 'g8'), gen('gerM', { estado: 'autorizado', autoriza: 'Gerente general', autorizaCorreo: correoCuenta('gerM'), historial: H2 })));
  await assertFails(setDoc(doc(ger1, 'compras', 'g8b'), gen('gerM', { estado: 'autorizado', autoriza: 'Gerente general' })));
  await assertFails(setDoc(doc(gerNo, 'compras', 'g8c'), gen('gerN', { estado: 'autorizado', autoriza: 'Gerente', autorizaCorreo: correoCuenta('gerN'), historial: H2 })));
  await assertSucceeds(setDoc(doc(gerNo, 'compras', 'g7'), gen('gerN', { estado: 'pedido' }))); });
await prueba('nadie más crea una compra ya autorizada', async () => { await assertFails(setDoc(doc(jefe1, 'compras', 'g9'), nueva(correoCuenta('jefM'), { pideRol: 'jefe', estado: 'autorizado' })));
  await assertFails(setDoc(doc(coord1, 'compras', 'g9b'), nueva(correoCuenta('coordM'), { pideRol: 'coordcompras', estado: 'autorizado', autorizaCorreo: correoCuenta('coordM') }))); });
await prueba('solo el Gerente general cambia el monto (ni la Jefe, ni la Coordinadora, ni otro Gerente, ni la persona de prueba)', async () => {
  for (const [db, v] of [[jefe1, 99999999], [coord1, 1], [gerNo, 1], [prueba_('gerente'), 1]]) await assertFails(setDoc(doc(db, 'ajustesApp', 'compras'), { montoGerente: v }));
  await assertSucceeds(setDoc(doc(ger1, 'ajustesApp', 'compras'), { montoGerente: 50000 }));
  await assertFails(setDoc(doc(ger1, 'ajustesApp', 'compras'), { montoGerente: -5 })); });
await prueba('con el monto más bajo, una compra de 100.000 ya pasa por el Gerente general', async () => { await sembrar(db => setDoc(doc(db, 'compras', 'g10'), compra({ valorAprox: 100000 })));
  await assertFails(updateDoc(doc(coord1, 'compras', 'g10'), { autorizaCorreo: correoCuenta('coordM'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 }));
  await assertSucceeds(updateDoc(doc(coord1, 'compras', 'g10'), { autorizaCorreo: correoCuenta('coordM'), estado: 'por-gerente', autorizaJefe: 'Coordinadora', historial: H1 })); });

console.log('Invitaciones y primer ingreso (A2)');
await limpiar();
const adminI = await cuenta('admI', 'admin');
const inv = (o = {}) => Object.assign({ nombre: 'Persona Inventada', rol: 'asistente', permisos: { equipos: 'ver' }, extras: [], por: 'Administrador', en: '2026-11-20' }, o);
const nuevoCtx = (uid, correo, verificado = true) => env.authenticatedContext(uid, { email: correo, email_verified: verificado, firebase: { sign_in_provider: 'password' } }).firestore();
const perfilDe = (correo, o = {}) => Object.assign({ nombre: 'Persona Inventada', correo, rol: 'asistente', codigo: 'invitacion', activo: true, en: '2026-11-20', permisos: { equipos: 'ver' }, extras: [] }, o);
async function entrarCon(uid, correo, perfil, { verificado = true, borrar = true } = {}) {
  const db = nuevoCtx(uid, correo, verificado), b = writeBatch(db);
  b.set(doc(db, 'usuarios', uid), perfil); if (borrar) b.delete(doc(db, 'invitaciones', correo)); return b.commit(); }
await prueba('el Administrador crea una invitación', () => assertSucceeds(setDoc(doc(adminI, 'invitaciones', 'ana.nueva@correo-inventado.test'), inv())));
await prueba('nadie más crea invitaciones (ni Bodega, ni la Jefe, ni las personas de prueba)', async () => {
  await assertFails(setDoc(doc(await cuenta('bodI', 'asistente'), 'invitaciones', 'otra@correo-inventado.test'), inv()));
  await assertFails(setDoc(doc(await cuenta('jefI', 'jefe'), 'invitaciones', 'otra@correo-inventado.test'), inv()));
  await assertFails(setDoc(doc(prueba_('jefe'), 'invitaciones', 'otra@correo-inventado.test'), inv()));
  await assertFails(setDoc(doc(prueba_('admin'), 'invitaciones', 'otra@correo-inventado.test'), inv())); });
await prueba('la invitación no sirve con un rol o nivel inventado, ni con el correo en mayúsculas', async () => {
  await assertFails(setDoc(doc(adminI, 'invitaciones', 'x1@correo-inventado.test'), inv({ rol: 'dios' })));
  await assertFails(setDoc(doc(adminI, 'invitaciones', 'x2@correo-inventado.test'), inv({ permisos: { inventario: 'jefe' } })));
  await assertFails(setDoc(doc(adminI, 'invitaciones', 'X3@correo-inventado.test'), inv())); });
await prueba('con el correo confirmado, la persona crea su perfil con lo de la invitación y la gasta', () => entrarCon('u1', 'ana.nueva@correo-inventado.test', perfilDe('ana.nueva@correo-inventado.test')).then(() => assertSucceeds(getDoc(doc(nuevoCtx('u1', 'ana.nueva@correo-inventado.test'), 'usuarios', 'u1')))));
await prueba('la invitación ya no existe (sirvió una sola vez)', async () => { let existe = true; await env.withSecurityRulesDisabled(async c => { existe = (await getDoc(doc(c.firestore(), 'invitaciones', 'ana.nueva@correo-inventado.test'))).exists(); }); if (existe) throw new Error('sigue existiendo'); });
await prueba('sin correo confirmado no se entra con invitación', async () => { await sembrar(db => setDoc(doc(db, 'invitaciones', 'dos@correo-inventado.test'), inv()));
  await assertFails(entrarCon('u2', 'dos@correo-inventado.test', perfilDe('dos@correo-inventado.test'), { verificado: false })); });
await prueba('nadie se pone otro rol que el de su invitación', async () => { await sembrar(db => setDoc(doc(db, 'invitaciones', 'tres@correo-inventado.test'), inv()));
  await assertFails(entrarCon('u3', 'tres@correo-inventado.test', perfilDe('tres@correo-inventado.test', { rol: 'jefe' }))); });
await prueba('nadie se da permisos de más que los de su invitación', async () => assertFails(entrarCon('u3', 'tres@correo-inventado.test', perfilDe('tres@correo-inventado.test', { permisos: { equipos: 'encargado' } }))));
await prueba('no se puede cambiar el nombre de la invitación', async () => assertFails(entrarCon('u3', 'tres@correo-inventado.test', perfilDe('tres@correo-inventado.test', { nombre: 'Otro Nombre' }))));
await prueba('no se queda con la invitación para usarla otra vez', async () => assertFails(entrarCon('u3', 'tres@correo-inventado.test', perfilDe('tres@correo-inventado.test'), { borrar: false })));
await prueba('un correo sin invitación no entra', async () => assertFails(entrarCon('u4', 'nadie@correo-inventado.test', perfilDe('nadie@correo-inventado.test'))));
await prueba('nadie usa la invitación de otro correo', async () => assertFails(entrarCon('u5', 'intruso@correo-inventado.test', perfilDe('tres@correo-inventado.test'))));
await prueba('cada persona lee solo su invitación', async () => { await assertSucceeds(getDoc(doc(nuevoCtx('u6', 'tres@correo-inventado.test'), 'invitaciones', 'tres@correo-inventado.test')));
  await assertFails(getDoc(doc(nuevoCtx('u7', 'intruso@correo-inventado.test'), 'invitaciones', 'tres@correo-inventado.test')));
  await assertFails(getDoc(doc(nuevoCtx('u6', 'tres@correo-inventado.test', false), 'invitaciones', 'tres@correo-inventado.test'))); });
await prueba('la persona entra con Google (correo ya confirmado)', async () => { await sembrar(db => setDoc(doc(db, 'invitaciones', 'goo@correo-inventado.test'), inv({ rol: 'compras', permisos: {} })));
  const db = env.authenticatedContext('ug', { email: 'goo@correo-inventado.test', email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore(), b = writeBatch(db);
  b.set(doc(db, 'usuarios', 'ug'), perfilDe('goo@correo-inventado.test', { rol: 'compras', permisos: {} })); b.delete(doc(db, 'invitaciones', 'goo@correo-inventado.test')); await assertSucceeds(b.commit()); });

{
  const jefeT = await cuenta('jefet', 'jefe'), gerT = await cuenta('gert', 'gerente');
  const baja = await cuenta('bajat', 'asistente'), otro = await cuenta('otrot', 'compras');
  const correoT = uid => uid + '@correo-inventado.test';
  const retirar = (db, quien, uid = 'bajat', rol = 'asistente', numero = 1, omitir = '', cambios = {}) => lote(db, b => {
    const correo = correoT(uid), alias = 'Persona retirada #' + numero;
    const firma = { quien, quienCorreo: correoT(quien), en: serverTimestamp() };
    const poner = (col, id, d) => { if (omitir !== col) b.set(doc(db, col, id), { ...d, ...cambios[col] }); };
    if (omitir !== 'usuarios') b.update(doc(db, 'usuarios', uid), { activo: false, retirado: true, nombre: alias });
    poner('contadorRetiros', 'actual', { numero, uid });
    poner('aliasRetiros', uid, { alias, correo });
    poner('correosRetirados', correo, { uid });
    poner('retiros', uid, { nombre: 'Persona ' + uid, correo, rol, caso: 'R-123', motivo: 'Fin de contrato', ...firma });
    poner('auditoriaPermisos', 'retiro-' + uid, { accion: 'retiro', aQuien: uid, ...firma });
    if (omitir !== 'invitaciones') b.delete(doc(db, 'invitaciones', correo));
  });
  await prueba('T9 solo Administrador propio, nunca a sí mismo ni a Dirección', async () => {
    await assertFails(retirar(jefeT, 'jefet'));
    await assertFails(retirar(otro, 'otrot'));
    await assertFails(retirar(prueba_('admin'), 'uid-admin'));
    for (const [id, rol] of [['admI','admin'], ['jefet','jefe'], ['gert','gerente']]) await assertFails(retirar(adminI, 'admI', id, rol));
  });
  const correo = correoT('bajat');
  await prueba('T9 lote íntegro y consecutivo obligatorio', async () => {
    await assertSucceeds(setDoc(doc(adminI, 'invitaciones', correo), inv()));
    for (const col of ['usuarios','contadorRetiros','aliasRetiros','correosRetirados','retiros','auditoriaPermisos','invitaciones']) {
      await assertFails(retirar(adminI, 'admI', 'bajat', 'asistente', 1, col));
    }
    await assertFails(retirar(adminI, 'admI', 'bajat', 'asistente', 2));
    for (const cambios of [
      { retiros: { motivo: '  ' } }, { retiros: { caso: '' } }, { retiros: { quien: 'otra' } },
      { retiros: { nombre: 'Otra identidad' } }, { aliasRetiros: { alias: 'Otro alias' } },
      { aliasRetiros: { motivo: 'Privado' } }, { auditoriaPermisos: { accion: 'cambio-manual' } }
    ]) await assertFails(retirar(adminI, 'admI', 'bajat', 'asistente', 1, '', cambios));
    await assertSucceeds(retirar(adminI, 'admI'));
  });
  await prueba('T9 identidad restringida y alias para activos', async () => {
    for (const db of [adminI, jefeT]) await assertSucceeds(getDocs(collection(db, 'retiros')));
    for (const db of [gerT, otro, prueba_('jefe'), baja]) await assertFails(getDoc(doc(db, 'retiros', 'bajat')));
    await assertSucceeds(getDocs(collection(otro, 'aliasRetiros')));
  });
  await prueba('T9 sin lecturas, reactivación ni reutilización del correo', async () => {
    for (const [col,id] of [['usuarios','bajat'],['invitaciones',correo],['articulos','x'],['aliasRetiros','bajat'],['ajustesApp','seguridad']]) await assertFails(getDoc(doc(baja, col, id)));
    await assertFails(updateDoc(doc(adminI, 'contadorRetiros', 'actual'), { numero: 2 }));
    await assertFails(updateDoc(doc(adminI, 'retiros', 'bajat'), { motivo: 'Otro motivo' }));
    await assertFails(deleteDoc(doc(adminI, 'aliasRetiros', 'bajat')));
    await assertFails(updateDoc(doc(adminI, 'usuarios', 'bajat'), { activo: true }));
    await assertFails(updateDoc(doc(adminI, 'usuarios', 'bajat'), { retirado: deleteField() }));
    await assertFails(setDoc(doc(adminI, 'invitaciones', correo), inv()));
    await sembrar(db => setDoc(doc(db, 'invitaciones', correo), inv()));
    await assertFails(entrarCon('otroUid', correo, perfilDe(correo)));
    await assertSucceeds(retirar(adminI, 'admI', 'otrot', 'compras', 2));
  });
}

console.log('Personas de prueba y consistencia');
await limpiar();
await prueba('el Administrador apaga las personas de prueba y dejan de leer y escribir (la Jefe ya no)', async () => {
  await sembrar(db => setDoc(doc(db, 'articulos', 'ar-1'), { nombre: 'Guantes', cantidad: 3 }));
  await assertFails(setDoc(doc(prueba_('jefe'), 'ajustesApp', 'seguridad'), { personasPrueba: false }));
  await assertFails(setDoc(doc(prueba_('admin'), 'ajustesApp', 'seguridad'), { personasPrueba: false }));
  const j = await cuenta('jefS', 'jefe'), a = await cuenta('admS', 'admin');
  await assertFails(setDoc(doc(j, 'ajustesApp', 'seguridad'), { personasPrueba: false }));
  await assertSucceeds(setDoc(doc(a, 'ajustesApp', 'seguridad'), { personasPrueba: false }));
  await assertFails(getDoc(doc(prueba_('asistente'), 'articulos', 'ar-1'))); await assertSucceeds(getDoc(doc(a, 'articulos', 'ar-1')));
  await assertSucceeds(setDoc(doc(a, 'ajustesApp', 'seguridad'), { personasPrueba: true })); await assertSucceeds(getDoc(doc(prueba_('asistente'), 'articulos', 'ar-1'))); });
await prueba('los niveles de las reglas coinciden con personas.js', async () => {
  globalThis.window = {}; await import('../personas.js'); const D = globalThis.window.DEMO, txt = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const base = txt.slice(txt.indexOf('function baseDe('), txt.indexOf('function nivel('));
  const filas = [...base.matchAll(/r == '(\w+)' \? \{ 'equipos': '(\w+)', 'inventario': '(\w+)', 'vehiculos': '(\w+)', 'reuniones': '(\w+)' \}/g)];
  if (filas.length !== D.ROLES.length) throw new Error(`reglas tienen ${filas.length} roles y personas.js ${D.ROLES.length}`);
  for (const [, rol, e, i, v, r] of filas) { const x = D.rolDe(rol); if (!x) throw new Error('rol que no está en personas.js: ' + rol);
    for (const [m, val] of [['equipos', e], ['inventario', i], ['vehiculos', v], ['reuniones', r]]) if (x.permisos[m] !== val) throw new Error(`${rol}/${m}: reglas «${val}», personas.js «${x.permisos[m]}»`); }
  // Cada persona de prueba: su correo tiene la forma que aceptan las reglas, el rol del correo es el de la persona y no se repite.
  const patron = new RegExp(txt.match(/matches\('(\^\(gerente[^']*)'\)/)[1]), vistos = new Set();
  for (const p of D.PERSONAS) {
    if (!patron.test(p.correo)) throw new Error('las reglas no aceptan el correo de ' + p.nombre + ': ' + p.correo);
    if (p.correo.split('.')[0] !== p.rol) throw new Error('el rol del correo no coincide con el de ' + p.nombre);
    if (vistos.has(p.correo)) throw new Error('correo repetido: ' + p.correo);
    vistos.add(p.correo);
  }
  const rolesRegla = txt.match(/function ROLES\(\) \{ return \[([^\]]*)\]/)[1].split(',').map(x => x.replace(/[' ]/g, '')).sort().join();
  if (rolesRegla !== D.ROLES.map(r => r.rol).sort().join()) throw new Error('ROLES() de las reglas no coincide con personas.js: ' + rolesRegla);
  // Los permisos extra fijos de las personas de prueba están en las reglas (y solo esas cuatro personas los tienen).
  for (const p of D.PERSONAS) for (const x of p.extras) if (!txt.includes(`'${p.correo}' ? ['${x}']`)) throw new Error('falta en las reglas el permiso extra «' + x + '» de ' + p.nombre);
  if (D.PERSONAS.filter(p => p.extras.length).length !== 4) throw new Error('las reglas solo conocen 4 personas de prueba con permisos extra');
  // Los 9 correos de prueba con informeSemanal coinciden con daInformePrueba() en firestore.rules.
  const bloqueInf = txt.slice(txt.indexOf('function daInformePrueba('), txt.indexOf('function daInformeSemanal('));
  const correosInfRegla = [...bloqueInf.matchAll(/'([^']+@example\.com)'/g)].map(m => m[1]).sort().join(',');
  if (correosInfRegla !== D.INFORME_SEMANAL_PRUEBA.slice().sort().join(',')) throw new Error('daInformePrueba() no coincide con INFORME_SEMANAL_PRUEBA: ' + correosInfRegla); });
await prueba('la matriz de roles (pruebas/matriz.mjs, plan sección 3) coincide con personas.js y con las reglas: Bodega sin Vehículos; Colaborador y Financiero sin Reuniones', async () => {
  globalThis.window = globalThis.window || {}; if (!globalThis.window.DEMO) await import('../personas.js');
  const D = globalThis.window.DEMO, { MATRIZ } = await import('./matriz.mjs'), txt = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  if (Object.keys(MATRIZ).sort().join() !== D.ROLES.map(r => r.rol).sort().join()) throw new Error('la matriz no tiene los mismos roles que personas.js');
  for (const [rol, m] of Object.entries(MATRIZ)) {
    for (const mod of ['equipos', 'inventario', 'vehiculos', 'reuniones']) if (D.rolDe(rol).permisos[mod] !== m.nivel[mod]) throw new Error(`${rol}/${mod}: la matriz dice «${m.nivel[mod]}» y personas.js «${D.rolDe(rol).permisos[mod]}»`);
    const visibles = ['equipos', 'inventario', 'vehiculos', 'reuniones'].filter(mod => m.nivel[mod] !== 'no');
    if (visibles.join() !== m.modulos.join()) throw new Error(`${rol}: módulos de la matriz ${m.modulos} y de sus niveles ${visibles}`);
    if (!txt.includes(`r == '${rol}' ? { 'equipos': '${m.nivel.equipos}', 'inventario': '${m.nivel.inventario}', 'vehiculos': '${m.nivel.vehiculos}', 'reuniones': '${m.nivel.reuniones}' }`)) throw new Error(`${rol}: las reglas (baseDe) no dicen lo que dice la matriz`);
  } });


console.log('Inventario: cada nivel lee solo lo suyo (B6)');
await limpiar();
await sembrar(async db => { await setDoc(doc(db, 'movimientos', 'mo-1'), { articulo: 'Guantes', cantidad: 2, tipo: 'salida' });
  await setDoc(doc(db, 'compras', 'cp-a'), compra({ pideUid: 'pide1', pide: 'Persona Uno' })); await setDoc(doc(db, 'compras', 'cp-b'), compra({ pideUid: 'pide2', pide: 'Persona Dos' }));
  await setDoc(doc(db, 'solicitudes', 'so-a'), { articulo: 'Guantes', cantidad: 1, pideUid: 'pide1', pideRol: 'profesional', estado: 'pendiente' });
  await setDoc(doc(db, 'solicitudes', 'so-b'), { articulo: 'Guantes', cantidad: 1, pideUid: 'pide2', pideRol: 'profesional', estado: 'pendiente' }); });
await prueba('quien solo pide no lee los movimientos de la bodega', async () => assertFails(getDoc(doc(await cuenta('pide1', 'profesional'), 'movimientos', 'mo-1'))));
await prueba('Bodega, Compras y quien solo ve sí leen los movimientos', async () => { await assertSucceeds(getDoc(doc(prueba_('asistente'), 'movimientos', 'mo-1')));
  await assertSucceeds(getDoc(doc(prueba_('compras'), 'movimientos', 'mo-1'))); await assertSucceeds(getDoc(doc(await cuenta('ver1', 'conductor', { permisos: { inventario: 'ver' } }), 'movimientos', 'mo-1'))); });
await prueba('una cuenta real que solo pide lee sus compras y sus pedidos, y no los de otros', async () => {
  const db = await cuenta('pide1', 'profesional');
  await assertSucceeds(getDoc(doc(db, 'compras', 'cp-a'))); await assertFails(getDoc(doc(db, 'compras', 'cp-b')));
  await assertSucceeds(getDoc(doc(db, 'solicitudes', 'so-a'))); await assertFails(getDoc(doc(db, 'solicitudes', 'so-b'))); });
await prueba('la lista que trae solo lo suyo se deja leer; la lista de todo, no', async () => {
  const db = await cuenta('pide1', 'profesional'), { query, where } = await import('firebase/firestore');
  await assertSucceeds(getDocs(query(collection(db, 'compras'), where('pideUid', '==', 'pide1'))));
  await assertFails(getDocs(collection(db, 'compras'))); await assertFails(getDocs(query(collection(db, 'compras'), where('pideUid', '==', 'pide2')))); });
await prueba('Bodega, Compras, la Jefe y el Gerente leen todas las compras', async () => { for (const r of ['asistente', 'compras', 'jefe', 'gerente']) await assertSucceeds(getDocs(collection(prueba_(r), 'compras'))); });
await prueba('al pedir, la cuenta real deja marcada su propia cuenta (no la de otra persona)', async () => {
  const db = await cuenta('pide3', 'asistente');
  await assertSucceeds(setDoc(doc(db, 'compras', 'cp-n1'), nueva(correoCuenta('pide3'), { pideRol: 'asistente', pideUid: 'pide3' })));
  await assertFails(setDoc(doc(db, 'compras', 'cp-n2'), nueva(correoCuenta('pide3'), { pideRol: 'asistente', pideUid: 'pide1' }))); });
await prueba('una compra con más de 100 líneas o más de 3 cotizaciones no se acepta', async () => {
  const db = await cuenta('pide4', 'asistente'), l = { que: 'X', cantidad: 1, unidad: 'unidades', valor: 1 };
  await assertSucceeds(setDoc(doc(db, 'compras', 'cp-l1'), nueva(correoCuenta('pide4'), { pideRol: 'asistente', pideUid: 'pide4', valorAprox: 5, lineas: [l, l, l, l, l], cotizaciones: [FOTO, FOTO, FOTO] })));
  await assertFails(setDoc(doc(db, 'compras', 'cp-l2'), nueva(correoCuenta('pide4'), { pideRol: 'asistente', pideUid: 'pide4', valorAprox: 101, lineas: Array(101).fill(l) })));
  await assertFails(setDoc(doc(db, 'compras', 'cp-l3'), nueva(correoCuenta('pide4'), { pideRol: 'asistente', pideUid: 'pide4', cotizaciones: [FOTO, FOTO, FOTO, FOTO] }))); });
await prueba('una persona solo con «solo ver» en Inventario no pide material ni compras', async () => {
  const db = await cuenta('ver2', 'conductor', { permisos: { inventario: 'ver' } });
  await assertFails(setDoc(doc(db, 'compras', 'cp-v'), nueva(correoCuenta('ver2'), { pideRol: 'conductor', pideUid: 'ver2' })));
  await assertFails(setDoc(doc(db, 'solicitudes', 'so-v'), { articulo: 'X', cantidad: 1, pideRol: 'conductor', estado: 'pendiente', pideUid: 'ver2' })); });


console.log('Roles nuevos: Colaborador, Financiero y Consulta');
await limpiar();
await sembrar(async db => { await setDoc(doc(db, 'movimientos', 'mo-9'), { articulo: 'Guantes', cantidad: 2, tipo: 'salida' }); await setDoc(doc(db, 'compras', 'cp-z'), compra({ pide: 'Persona Uno' }));
  await setDoc(doc(db, 'equipos', 'eq-9'), { serial: 'ZZZ', estado: 'bodega', historial: [] }); await setDoc(doc(db, 'vehiculos', 've-9'), { placa: 'AAA111', km: 10 }); await setDoc(doc(db, 'reuniones', 're-9'), { titulo: 'X' }); });
await prueba('Financiero lee todas las compras y los movimientos, y no lee Equipos ni Vehículos', async () => { const db = prueba_('financiero');
  await assertSucceeds(getDoc(doc(db, 'compras', 'cp-z'))); await assertSucceeds(getDoc(doc(db, 'movimientos', 'mo-9')));
  await assertFails(getDoc(doc(db, 'equipos', 'eq-9'))); await assertFails(getDoc(doc(db, 'vehiculos', 've-9'))); });
await prueba('Financiero ya no pide compras (solo material) y tampoco las autoriza ni las compra', async () => { const db = prueba_('financiero');
  await assertFails(setDoc(doc(db, 'compras', 'cp-f1'), nueva('financiero', { pideRol: 'financiero' })));
  await assertFails(updateDoc(doc(db, 'compras', 'cp-z'), { autorizaCorreo: CORREOS.financiero, estado: 'autorizado', autoriza: 'X' })); });
await prueba('Consulta lee inventario y vehículos y no cambia nada ni lee Equipos', async () => { const db = prueba_('consulta');
  await assertSucceeds(getDoc(doc(db, 'compras', 'cp-z'))); await assertSucceeds(getDoc(doc(db, 'vehiculos', 've-9'))); await assertFails(getDoc(doc(db, 'equipos', 'eq-9')));
  await assertFails(setDoc(doc(db, 'compras', 'cp-c1'), nueva('consulta', { pideRol: 'consulta' }))); await assertFails(setDoc(doc(db, 'articulos', 'ar-c'), { nombre: 'X', cantidad: 1 })); });
await prueba('Colaborador no pide compras y no ve Reuniones, Equipos, Vehículos ni movimientos', async () => { const db = prueba_('colaborador');
  await assertFails(setDoc(doc(db, 'compras', 'cp-o1'), nueva('colaborador', { pideRol: 'colaborador' })));
  await assertFails(getDoc(doc(db, 'reuniones', 're-9'))); await assertFails(getDoc(doc(db, 'equipos', 'eq-9'))); await assertFails(getDoc(doc(db, 'vehiculos', 've-9')));
  await assertFails(getDoc(doc(db, 'movimientos', 'mo-9'))); });
await prueba('el Administrador le da a un Colaborador el nivel «finanzas» y ahora lee todas las compras', async () => {
  const a = await cuenta('admN', 'admin'); await cuenta('colN', 'colaborador');
  await assertSucceeds(updateDoc(doc(a, 'usuarios', 'colN'), { permisos: { inventario: 'finanzas' } }));
  await assertSucceeds(getDocs(collection(env.authenticatedContext('colN', { email: 'colN@correo-inventado.test', email_verified: true }).firestore(), 'compras'))); });
await prueba('solo vale el correo con el rol al principio y @example.com', async () => {
  const como = c => env.authenticatedContext('x-' + c, { email: c, email_verified: false }).firestore();
  await assertSucceeds(getDoc(doc(como('jefe.cualquiera.nombre@example.com'), 'compras', 'cp-z')));
  for (const malo of ['jefe@example.com', 'otro.jefe.nombre@example.com', 'jefe.nombre@otro.com', 'Jefe.Nombre@example.com', 'dios.nombre@example.com', 'jefe.nombre@example.com.mx'])
    await assertFails(getDoc(doc(como(malo), 'compras', 'cp-z'))); });

console.log('Revisión de seguridad, paso 1: Dirección (Administrador, Gerente y Jefe) solo desde la consola');
await limpiar();
await prueba('el Administrador no invita a un Gerente, ni a una Jefe, ni a otro Administrador', async () => { const a = await cuenta('admR1', 'admin');
  await assertFails(setDoc(doc(a, 'invitaciones', 'ger.nuevo@correo-inventado.test'), inv({ rol: 'gerente', permisos: {} })));
  await assertFails(setDoc(doc(a, 'invitaciones', 'jef.nueva@correo-inventado.test'), inv({ rol: 'jefe', permisos: {} })));
  await assertFails(setDoc(doc(a, 'invitaciones', 'adm.nuevo@correo-inventado.test'), inv({ rol: 'admin', permisos: {} })));
  await assertSucceeds(setDoc(doc(a, 'invitaciones', 'bod.nuevo@correo-inventado.test'), inv())); });
await prueba('el Administrador no crea códigos de Gerente, Jefe ni Administrador (se crean a mano en la consola)', async () => { const a = await cuenta('admR2', 'admin');
  await assertFails(setDoc(doc(a, 'codigosDireccion', 'GER-CODIGO-LARGO-1'), { rol: 'gerente', activo: true, por: 'Admin', en: '2026-11-20' }));
  await assertFails(setDoc(doc(a, 'codigosDireccion', 'JEF-CODIGO-LARGO-1'), { rol: 'jefe', activo: true, por: 'Admin', en: '2026-11-20' }));
  await assertFails(setDoc(doc(a, 'codigosDireccion', 'ADN-CODIGO-LARGO-1'), { rol: 'admin', activo: true, por: 'Admin', en: '2026-11-20' }));
  await assertFails(setDoc(doc(a, 'codigos', 'ADN-CODIGO-LARGO-2'), { rol: 'admin', activo: true, por: 'Admin', en: '2026-11-20' })); });
await prueba('un código de Dirección (Gerente o Administrador) puesto a mano en la consola sirve una sola vez', async () => {
  await sembrar(async db => {
    await setDoc(doc(db, 'codigosDireccion', 'GER-A-MANO-1234'), { rol: 'gerente', activo: true, por: 'consola', en: '2026-11-20' });
    await setDoc(doc(db, 'codigosDireccion', 'ADN-A-MANO-1234'), { rol: 'admin', activo: true, por: 'consola', en: '2026-11-20' }); });
  const db = nuevoCtx('gerNuevo', 'gernuevo@correo-inventado.test'), b = writeBatch(db);
  b.set(doc(db, 'usuarios', 'gerNuevo'), { nombre: 'Gerente Nuevo', correo: 'gernuevo@correo-inventado.test', rol: 'gerente', codigo: 'GER-A-MANO-1234', activo: true, en: '2026-11-20' });
  b.delete(doc(db, 'codigosDireccion', 'GER-A-MANO-1234')); await assertSucceeds(b.commit());
  const dbA = nuevoCtx('admNuevo', 'admnuevo@correo-inventado.test'), bA = writeBatch(dbA);
  bA.set(doc(dbA, 'usuarios', 'admNuevo'), { nombre: 'Admin Nuevo', correo: 'admnuevo@correo-inventado.test', rol: 'admin', codigo: 'ADN-A-MANO-1234', activo: true, en: '2026-11-20' });
  bA.delete(doc(dbA, 'codigosDireccion', 'ADN-A-MANO-1234')); await assertSucceeds(bA.commit()); });

console.log('Revisión de seguridad, pasos 2 y 3: compras (valor, sin autorizar, Gerente con otro Gerente, respaldo de 2 días)');
await limpiar();
const hace = dias => Timestamp.fromMillis(Date.now() - dias * 86400000);
const linea = (valor, extra = {}) => Object.assign({ que: 'X', cantidad: 1, unidad: 'unidades', valor, articuloId: '' }, extra);
await prueba('una compra «sin autorizar» nace sin revisar (la cuenta real de Compras la registra bien)', async () => { const db = await cuenta('cmpS', 'compras'), yo = correoCuenta('cmpS');
  await assertFails(setDoc(doc(db, 'compras', 'sa-1'), nueva(yo, { estado: 'sin-autorizar', pideRol: 'compras', revisada: true, pideUid: 'cmpS' })));
  await assertSucceeds(setDoc(doc(db, 'compras', 'sa-2'), nueva(yo, { estado: 'sin-autorizar', pideRol: 'compras', revisada: false, pideUid: 'cmpS' }))); });
await prueba('el valor de la compra: no negativo, número, y no menor que la suma de sus líneas', async () => { const db = prueba_('asistente');
  await assertFails(setDoc(doc(db, 'compras', 'v-1'), nueva('asistente', { pideRol: 'asistente', valorAprox: -5 })));
  await assertFails(setDoc(doc(db, 'compras', 'v-2'), nueva('asistente', { pideRol: 'asistente', valorAprox: '100' })));
  await assertFails(setDoc(doc(db, 'compras', 'v-3'), nueva('asistente', { pideRol: 'asistente', valorAprox: 10, lineas: [linea(500000), linea(600000)] })));
  await assertSucceeds(setDoc(doc(db, 'compras', 'v-4'), nueva('asistente', { pideRol: 'asistente', valorAprox: 1100000, lineas: [linea(500000), linea(600000)] }))); });
await prueba('una línea sin valor numérico no se acepta', () => assertFails(setDoc(doc(prueba_('asistente'), 'compras', 'v-5'), nueva('asistente', { pideRol: 'asistente', valorAprox: 100, lineas: [linea('mucho')] }))));
await prueba('la compra lleva el correo de quien la pide y la hora del servidor (no se inventan)', async () => { const db = prueba_('logistica');
  await assertFails(setDoc(doc(db, 'compras', 'm-1'), nueva('logistica', { pideCorreo: 'otra.persona@example.com' })));
  await assertFails(setDoc(doc(db, 'compras', 'm-2'), compra({ pideRol: 'logistica' })));
  await assertFails(setDoc(doc(db, 'compras', 'm-3'), nueva('logistica', { creadoEn: hace(5) })));
  await assertFails(setDoc(doc(db, 'compras', 'm-4'), nueva('logistica', { creadoEn: '2026-11-20' }))); });
const gerA = await cuenta('gerA', 'gerente'), gerB = await cuenta('gerB', 'gerente'), genG = await cuenta('genG', 'gerente', { extras: ['general'] }), jefG = await cuenta('jefG', 'jefe'), coordG = await cuenta('coordG', 'coordcompras');
await prueba('lo que pide un Gerente (no general) lo decide la Coordinadora o la Jefe con cuenta propia (T7): no él ni otro Gerente que no es general', async () => {
  await assertSucceeds(setDoc(doc(gerA, 'compras', 'gg-1'), nueva(correoCuenta('gerA'), { pide: 'Gerente A', pideRol: 'gerente', pideUid: 'gerA' })));
  await assertSucceeds(setDoc(doc(gerA, 'compras', 'gg-1b'), nueva(correoCuenta('gerA'), { pide: 'Gerente A', pideRol: 'gerente', pideUid: 'gerA' })));
  await assertFails(updateDoc(doc(gerA, 'compras', 'gg-1'), { autorizaCorreo: correoCuenta('gerA'), estado: 'autorizado', autoriza: 'Gerente A', historial: H1 }));
  await assertFails(updateDoc(doc(gerB, 'compras', 'gg-1'), { autorizaCorreo: correoCuenta('gerB'), estado: 'autorizado', autoriza: 'Gerente B', historial: H1 }));
  await assertSucceeds(updateDoc(doc(jefG, 'compras', 'gg-1b'), { autorizaCorreo: correoCuenta('jefG'), estado: 'autorizado', autoriza: 'Jefa', historial: H1 }));
  await assertSucceeds(updateDoc(doc(coordG, 'compras', 'gg-1'), { autorizaCorreo: correoCuenta('coordG'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });
await prueba('el Gerente general también puede rechazar la compra de otro Gerente', async () => {
  await assertSucceeds(setDoc(doc(gerA, 'compras', 'gg-2'), nueva(correoCuenta('gerA'), { pide: 'Gerente A', pideRol: 'gerente', pideUid: 'gerA' })));
  await assertSucceeds(updateDoc(doc(genG, 'compras', 'gg-2'), { autorizaCorreo: correoCuenta('genG'), estado: 'rechazado', autoriza: 'Gerente general', motivoRechazo: 'No', historial: H1 })); });
await prueba('la compra de un Gerente de prueba la decide la Coordinadora de prueba; Oscar (Gerente general de prueba) no decide lo suyo, y otro Gerente que no es general tampoco', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'gg-3'), nueva('gerente.oscar.munoz@example.com', { pide: 'Oscar', pideRol: 'gerente' })));
  await assertFails(updateDoc(doc(prueba_('gerente'), 'compras', 'gg-3'), { autorizaCorreo: CORREOS.gerente, estado: 'autorizado', autoriza: 'Oscar', historial: H1 }));
  const otro = env.authenticatedContext('uid-otro-gerente', { email: 'gerente.otra.persona@example.com', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
  await assertFails(updateDoc(doc(otro, 'compras', 'gg-3'), { autorizaCorreo: 'gerente.otra.persona@example.com', estado: 'autorizado', autoriza: 'Otra', historial: H1 }));
  await assertSucceeds(updateDoc(doc(prueba_('coordcompras'), 'compras', 'gg-3'), { autorizaCorreo: CORREOS.coordcompras, estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });
await prueba('no hay «respaldo de 2 días»: un Gerente que no es general no se salta a la Coordinadora por mucho que pasen los días; el Gerente general decide sin esperar', async () => {
  await sembrar(async db => { await setDoc(doc(db, 'compras', 'rs-1'), compra({ pideRol: 'logistica', pideCorreo: CORREOS.logistica, creadoEn: hace(1) }));
    await setDoc(doc(db, 'compras', 'rs-2'), compra({ pideRol: 'logistica', pideCorreo: CORREOS.logistica, creadoEn: hace(3), valorAprox: 5000000 })); });
  await assertFails(updateDoc(doc(gerA, 'compras', 'rs-2'), { autorizaCorreo: correoCuenta('gerA'), estado: 'autorizado', autoriza: 'Gerente A', historial: H1 }));
  await assertFails(updateDoc(doc(gerA, 'compras', 'rs-2'), { autorizaCorreo: correoCuenta('gerA'), estado: 'rechazado', autoriza: 'Gerente A', motivoRechazo: 'No', historial: H1 }));
  await assertSucceeds(updateDoc(doc(genG, 'compras', 'rs-1'), { autorizaCorreo: correoCuenta('genG'), estado: 'autorizado', autoriza: 'Gerente general', historial: H1 })); });
await prueba('con cuentas propias cada paso cabe en el límite de expresiones: Compras compra y Bodega recibe', async () => {
  const cmp = await cuenta('cmpL', 'compras'), bod = await cuenta('bodL', 'asistente');
  await sembrar(db => setDoc(doc(db, 'compras', 'lm-1'), compra({ estado: 'autorizado' })));
  await assertSucceeds(updateDoc(doc(cmp, 'compras', 'lm-1'), { estado: 'comprado', proveedor: 'Ferretería', valorReal: 100000, fechaCompra: '2026-11-20', factura: '', compradaPorCorreo: correoCuenta('cmpL'), historial: H1 }));
  await assertSucceeds(updateDoc(doc(bod, 'compras', 'lm-1'), { estado: 'recibido', entregadoA: 'Persona', historial: H2 })); });
await prueba('con cuentas propias: la Coordinadora revisa lo «sin autorizar» (también la Jefe) y el Gerente general autoriza lo que le pasó la Coordinadora', async () => {
  await sembrar(async db => { await setDoc(doc(db, 'compras', 'lm-2-j'), compra({ estado: 'sin-autorizar' })); await setDoc(doc(db, 'compras', 'lm-2'), compra({ estado: 'sin-autorizar' })); await setDoc(doc(db, 'compras', 'lm-3'), compra({ estado: 'por-gerente', valorAprox: 6000000 })); await setDoc(doc(db, 'compras', 'lm-4'), compra({ estado: 'por-gerente', valorAprox: 6000000 })); });
  await assertSucceeds(updateDoc(doc(jefG, 'compras', 'lm-2-j'), { revisadaPorCorreo: correoCuenta('jefG'), revisada: true, historial: H1 }));
  await assertSucceeds(updateDoc(doc(coordG, 'compras', 'lm-2'), { revisadaPorCorreo: correoCuenta('coordG'), revisada: true, historial: H1 }));
  await assertFails(updateDoc(doc(gerA, 'compras', 'lm-3'), { autorizaCorreo: correoCuenta('gerA'), estado: 'autorizado', autoriza: 'Gerente A', historial: H1 }));
  await assertSucceeds(updateDoc(doc(genG, 'compras', 'lm-3'), { autorizaCorreo: correoCuenta('genG'), estado: 'autorizado', autoriza: 'Gerente general', historial: H1 }));
  await assertFails(updateDoc(doc(coordG, 'compras', 'lm-4'), { autorizaCorreo: correoCuenta('coordG'), estado: 'autorizado', autoriza: 'Coordinadora', historial: H1 })); });

console.log('Revisión de seguridad, paso 4: el historial de las compras solo crece');
await limpiar();
const lineaH = { fecha: '2026-11-20T12:00:00Z', texto: 'Paso nuevo', por: 'Alguien' }, coordH = await cuenta('coordH', 'coordcompras');
const cambiada = [Object.assign({}, H1[0], { texto: 'Lo borré y puse otra cosa' }), lineaH];
const pasos4 = [
  ['decidir (la Coordinadora autoriza)', () => coordH, { estado: 'pedido' }, { estado: 'autorizado', autoriza: 'Coordinadora', autorizaCorreo: correoCuenta('coordH') }],
  ['comprar (Compras)', () => prueba_('compras'), { estado: 'autorizado' }, { estado: 'comprado', proveedor: 'X', valorReal: 1, fechaCompra: '2026-11-20', factura: '', compradaPorCorreo: CORREOS.compras }],
  ['recibir (Bodega)', () => prueba_('asistente'), { estado: 'comprado' }, { estado: 'recibido', entregadoA: 'Persona' }],
  ['marcar revisada (la Coordinadora)', () => coordH, { estado: 'sin-autorizar' }, { revisada: true, revisadaPorCorreo: correoCuenta('coordH') }]
];
for (const [nombre, quien, semilla, cambio] of pasos4) {
  await prueba('historial, ' + nombre + ': vaciarlo, no tocarlo, cambiar una línea vieja o agregar dos, falla; agregar una línea sí', async () => {
    const id = 'h-' + nombre.slice(0, 5).replace(/\W/g, '');
    await sembrar(db => setDoc(doc(db, 'compras', id), compra(Object.assign({ historial: H1 }, semilla))));
    const d = doc(quien(), 'compras', id);
    await assertFails(updateDoc(d, Object.assign({}, cambio, { historial: [] })));
    await assertFails(updateDoc(d, Object.assign({}, cambio)));
    await assertFails(updateDoc(d, Object.assign({}, cambio, { historial: cambiada })));
    await assertFails(updateDoc(d, Object.assign({}, cambio, { historial: H1.concat([lineaH, lineaH]) })));
    await assertSucceeds(updateDoc(d, Object.assign({}, cambio, { historial: H1.concat([lineaH]) }))); });
}

console.log('Revisión de seguridad, paso 5: pausar detiene todo y el código exige correo confirmado');
await limpiar();
await prueba('una cuenta pausada de Transporte no revisa una novedad (pausar sí detiene todo)', async () => {
  await sembrar(db => setDoc(doc(db, 'novedades', 'nv-p'), { placa: 'AAA111', costo: 0, revisada: false, tipo: 'llanta' }));
  const pausada = await cuenta('carP', 'carros', { activo: false }), activa = await cuenta('carA', 'carros');
  const cambio = { costo: 10, revisada: true, revisadaPor: 'X', revisadaEn: '2026-11-20', nota: '' };
  await assertFails(updateDoc(doc(pausada, 'novedades', 'nv-p'), cambio));
  await assertSucceeds(updateDoc(doc(activa, 'novedades', 'nv-p'), cambio)); });
await prueba('una cuenta sin perfil o con el correo sin confirmar tampoco revisa novedades', async () => {
  await sembrar(db => setDoc(doc(db, 'novedades', 'nv-q'), { placa: 'AAA111', costo: 0, revisada: false, tipo: 'llanta' }));
  const cambio = { costo: 10, revisada: true, revisadaPor: 'X', revisadaEn: '2026-11-20', nota: '' };
  await sembrar(db => setDoc(doc(db, 'usuarios', 'carS'), { nombre: 'Sin Confirmar', correo: 'cars@correo-inventado.test', rol: 'carros', codigo: 'X', activo: true, en: '2026-11-20' }));
  await assertFails(updateDoc(doc(env.authenticatedContext('carS', { email: 'cars@correo-inventado.test', email_verified: false }).firestore(), 'novedades', 'nv-q'), cambio));
  await assertFails(updateDoc(doc(env.authenticatedContext('sinPerfil2', { email: 'sp2@correo-inventado.test', email_verified: true }).firestore(), 'novedades', 'nv-q'), cambio)); });
await prueba('con el código, el perfil solo se crea con el correo confirmado', async () => {
  await sembrar(db => setDoc(doc(db, 'codigos', 'BOD-SINC-ONFI'), { rol: 'asistente', activo: true, por: 'Jefa', en: '2026-11-20' }));
  const perfilCod = correo => ({ nombre: 'Persona Nueva', correo, rol: 'asistente', codigo: 'BOD-SINC-ONFI', activo: true, en: '2026-11-20' });
  await assertFails(setDoc(doc(nuevoCtx('cc1', 'cc1@correo-inventado.test', false), 'usuarios', 'cc1'), perfilCod('cc1@correo-inventado.test')));
  await assertSucceeds(setDoc(doc(nuevoCtx('cc2', 'cc2@correo-inventado.test', true), 'usuarios', 'cc2'), perfilCod('cc2@correo-inventado.test'))); });

console.log('Revisión de seguridad, paso 6: la bodega deja rastro de cada cambio de cantidad');
await limpiar();
const sinVacios = m => { for (const k of Object.keys(m)) if (m[k] === undefined) delete m[k]; return m; };
const movDe = (o = {}) => sinVacios(Object.assign({ articuloId: 'ar-m', articulo: 'Guantes', tipo: 'entrada', motivo: 'compra', cantidad: 2, saldo: 7, persona: '', proyecto: '', nota: '', compraId: '', solicitudId: '', bodega: 'Riohacha', por: 'Bodega', porRol: 'asistente', fecha: '2026-11-20T10:00:00Z' }, o));
const bodegaR = await cuenta('bodR', 'asistente');
const sembrarArt = (id = 'ar-m', extra = {}) => sembrar(db => setDoc(doc(db, 'articulos', id), Object.assign({ nombre: 'Guantes', categoria: 'EPP', unidad: 'pares', cantidad: 5, minimo: 2, maximo: 10, ubicacion: 'A1', costo: 100, proveedor: 'X', bodega: 'Riohacha' }, extra)));
await prueba('Bodega no cambia la cantidad sin dejar el movimiento (ni con la prueba pública ni con cuenta propia)', async () => { await sembrarArt();
  await assertFails(updateDoc(doc(prueba_('asistente'), 'articulos', 'ar-m'), { cantidad: 99 }));
  await assertFails(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { cantidad: 99 }));
  await assertFails(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { cantidad: 6, ultimoMov: 'mo-que-no-existe' })); });
await prueba('con su movimiento y su copia de existencias en la misma escritura, sí (entrada, salida y ajuste)', async () => {
  const guardar = (id, cantidad, mov, copia) => lote(bodegaR, b => {
    b.update(doc(bodegaR, 'articulos', 'ar-m'), { cantidad, ultimoMov: id });
    b.set(doc(bodegaR, 'movimientos', id), movDe(mov));
    if (copia != null) ponerExistencia(b, bodegaR, 'ar-m', { cantidad: copia });
  });
  await assertFails(guardar('mo-1', 7, {}, null));
  await assertFails(guardar('mo-1', 7, {}, 6));
  await assertSucceeds(guardar('mo-1', 7, {}, 7));
  await assertSucceeds(guardar('mo-2', 4, { tipo: 'salida', motivo: 'entrega', cantidad: 3, saldo: 4 }, 4));
  await assertSucceeds(guardar('mo-3', 1, { tipo: 'ajuste', motivo: 'conteo', cantidad: -3, saldo: 1 }, 1));
});
await prueba('la diferencia tiene que ser la del movimiento (no más, no menos, no con otro signo)', async () => { await sembrarArt();
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-m'), { cantidad: 50, ultimoMov: 'mo-4' }); b.set(doc(bodegaR, 'movimientos', 'mo-4'), movDe()); }));
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-m'), { cantidad: 7, ultimoMov: 'mo-5' }); b.set(doc(bodegaR, 'movimientos', 'mo-5'), movDe({ tipo: 'salida' })); }));
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-m'), { cantidad: 7, ultimoMov: 'mo-6' }); b.set(doc(bodegaR, 'movimientos', 'mo-6'), movDe({ articuloId: 'otro-articulo' })); })); });
await prueba('no se reusa un movimiento viejo para justificar otro cambio', async () => { await sembrarArt();
  await sembrar(db => setDoc(doc(db, 'movimientos', 'mo-viejo'), movDe()));
  await assertFails(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { cantidad: 7, ultimoMov: 'mo-viejo' })); });
await prueba('Bodega edita datos del artículo (sin cambiar la cantidad) y no puede meter campos raros', async () => { await sembrarArt();
  await assertSucceeds(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { ubicacion: 'B2', minimo: 3 }));
  await assertFails(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { extraRaro: 'x' })); });
await prueba('Kárdex: el costo (promedio) solo cambia con un ajuste de cantidad 0 en la misma escritura; nunca negativo ni texto', async () => { await sembrarArt('ar-c1');
  await assertFails(updateDoc(doc(bodegaR, 'articulos', 'ar-c1'), { costo: 150 }));
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-c1'), { costo: -5, ultimoMov: 'mo-c0' }); b.set(doc(bodegaR, 'movimientos', 'mo-c0'), movDe({ articuloId: 'ar-c1', tipo: 'ajuste', motivo: 'precio', cantidad: 0, saldo: 5 })); }));
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-c1'), { costo: 'caro', ultimoMov: 'mo-c0b' }); b.set(doc(bodegaR, 'movimientos', 'mo-c0b'), movDe({ articuloId: 'ar-c1', tipo: 'ajuste', motivo: 'precio', cantidad: 0, saldo: 5 })); }));
  await assertSucceeds(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-c1'), { costo: 150, ultimoMov: 'mo-c1' }); b.set(doc(bodegaR, 'movimientos', 'mo-c1'), movDe({ articuloId: 'ar-c1', tipo: 'ajuste', motivo: 'precio', cantidad: 0, saldo: 5, costoUnit: 150 })); })); });
await prueba('un artículo nuevo con cantidad trae su movimiento; sin cantidad no hace falta', async () => {
  await assertFails(setDoc(doc(bodegaR, 'articulos', 'ar-n1'), { nombre: 'Nuevo', cantidad: 8, bodega: 'Riohacha' }));
  const nuevo = { nombre: 'Nuevo', categoria: '', unidad: '', cantidad: 0, bodega: 'Riohacha' };
  await assertFails(setDoc(doc(bodegaR, 'articulos', 'ar-n2'), nuevo));
  await assertSucceeds(crearArticulo(bodegaR, 'ar-n2', nuevo));
  await assertSucceeds(lote(bodegaR, b => {
    const datos = { ...nuevo, cantidad: 8, ultimoMov: 'mo-n3', bodega: 'Bogotá' };
    b.set(doc(bodegaR, 'articulos', 'ar-n3'), datos);
    ponerExistencia(b, bodegaR, 'ar-n3', datos);
    b.set(doc(bodegaR, 'movimientos', 'mo-n3'), movDe({ articuloId: 'ar-n3', bodega: 'Bogotá', motivo: 'inicial', cantidad: 8, saldo: 8 }));
  })); });
await prueba('las 3 bodegas: un artículo nuevo solo nace en Riohacha, Guamal o Bogotá (sin bodega o con otra, no)', async () => {
  for (const b of ['Riohacha', 'Guamal', 'Bogotá']) await assertSucceeds(crearArticulo(bodegaR, 'ar-b-' + b, { nombre: 'Nuevo ' + b, cantidad: 0, bodega: b }));
  await assertFails(setDoc(doc(bodegaR, 'articulos', 'ar-b-sin'), { nombre: 'Sin bodega', cantidad: 0 }));
  await assertFails(setDoc(doc(bodegaR, 'articulos', 'ar-b-otra'), { nombre: 'Otra', cantidad: 0, bodega: 'Medellín' }));
  await assertFails(setDoc(doc(bodegaR, 'articulos', 'ar-b-min'), { nombre: 'Minúscula', cantidad: 0, bodega: 'riohacha' })); });
await prueba('un artículo no cambia de bodega con una edición (para eso es el traslado)', async () => { await sembrarArt();
  await assertFails(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { bodega: 'Guamal' }));
  await assertSucceeds(updateDoc(doc(bodegaR, 'articulos', 'ar-m'), { ubicacion: 'Estante B2' })); });
await prueba('traslado entre bodegas: sale de una (con su movimiento) y entra a la otra, en una sola escritura', async () => {
  await sembrarArt('ar-t1', { cantidad: 10, bodega: 'Riohacha' }); await sembrarArt('ar-t2', { cantidad: 1, bodega: 'Guamal' });
  await assertSucceeds(lote(bodegaR, b => {
    ponerExistencia(b, bodegaR, 'ar-t1', { cantidad: 6 });
    ponerExistencia(b, bodegaR, 'ar-t2', { cantidad: 5, bodega: 'Guamal' });
    b.update(doc(bodegaR, 'articulos', 'ar-t1'), { cantidad: 6, ultimoMov: 'mo-t1' }); b.set(doc(bodegaR, 'movimientos', 'mo-t1'), movDe({ articuloId: 'ar-t1', tipo: 'salida', motivo: 'traslado', cantidad: 4, saldo: 6, trasladoId: 'tr-1', bodegaOtra: 'Guamal' }));
    b.update(doc(bodegaR, 'articulos', 'ar-t2'), { cantidad: 5, ultimoMov: 'mo-t2' }); b.set(doc(bodegaR, 'movimientos', 'mo-t2'), movDe({ articuloId: 'ar-t2', bodega: 'Guamal', bodegaOtra: 'Riohacha', tipo: 'entrada', motivo: 'traslado', cantidad: 4, saldo: 5, trasladoId: 'tr-1' })); }));
  // Si en la bodega de destino no estaba, se crea ahí con su movimiento.
  await assertSucceeds(lote(bodegaR, b => {
    ponerExistencia(b, bodegaR, 'ar-t1', { cantidad: 4 });
    ponerExistencia(b, bodegaR, 'ar-t3', { cantidad: 2, bodega: 'Bogotá' });
    b.update(doc(bodegaR, 'articulos', 'ar-t1'), { cantidad: 4, ultimoMov: 'mo-t3' }); b.set(doc(bodegaR, 'movimientos', 'mo-t3'), movDe({ articuloId: 'ar-t1', tipo: 'salida', motivo: 'traslado', cantidad: 2, saldo: 4, trasladoId: 'tr-2', bodegaOtra: 'Bogotá' }));
    b.set(doc(bodegaR, 'articulos', 'ar-t3'), { nombre: 'Guantes', categoria: 'EPP', unidad: 'pares', cantidad: 2, ultimoMov: 'mo-t4', minimo: 2, maximo: 10, ubicacion: '', costo: 100, proveedor: 'X', bodega: 'Bogotá' });
    b.set(doc(bodegaR, 'movimientos', 'mo-t4'), movDe({ articuloId: 'ar-t3', bodega: 'Bogotá', bodegaOtra: 'Riohacha', tipo: 'entrada', motivo: 'traslado', cantidad: 2, saldo: 2, trasladoId: 'tr-2' })); }));
  // No se puede sacar de una bodega más de lo que hay, ni sumar a la otra sin que salga de la primera.
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-t1'), { cantidad: -1, ultimoMov: 'mo-t5' }); b.set(doc(bodegaR, 'movimientos', 'mo-t5'), movDe({ articuloId: 'ar-t1', tipo: 'salida', motivo: 'traslado', cantidad: 5, saldo: -1 })); }));
  await assertFails(lote(bodegaR, b => { b.update(doc(bodegaR, 'articulos', 'ar-t2'), { cantidad: 50, ultimoMov: 'mo-t6' }); b.set(doc(bodegaR, 'movimientos', 'mo-t6'), movDe({ articuloId: 'ar-t2', bodega: 'Guamal', tipo: 'entrada', motivo: 'traslado', cantidad: 4, saldo: 50 })); })); });
await prueba('recibir una compra de 5 artículos (cuenta propia de Bodega) cabe en los límites de las reglas', async () => {
  const ids = ['r1', 'r2', 'r3', 'r4', 'r5'];
  const bodegasR = ['Riohacha', 'Guamal', 'Bogotá', 'Riohacha', 'Guamal'];   // cada línea llega a su bodega (la tercera, a otra que la pedida)
  await sembrar(async db => { for (const [k, i] of ids.entries()) await setDoc(doc(db, 'articulos', 'ar-' + i), { nombre: i, cantidad: 1, bodega: bodegasR[k] });
    await setDoc(doc(db, 'compras', 'cp-5'), compra({ estado: 'comprado', historial: H1 })); });
  await assertSucceeds(lote(bodegaR, b => { b.update(doc(bodegaR, 'compras', 'cp-5'), { estado: 'recibido', entregadoA: '', historial: H2 });
    for (const [k, i] of ids.entries()) {
      const bodega = bodegasR[k], artId = 'ar-' + i;
      b.update(doc(bodegaR, 'articulos', artId), { cantidad: 3, ultimoMov: 'mo-' + i });
      b.set(doc(bodegaR, 'movimientos', 'mo-' + i), movDe({ articuloId: artId, bodega, saldo: 3, lineaArticuloId: i === 'r3' ? 'ar-r1' : undefined }));
      const copia = existenciaDe({ nombre: i, cantidad: 3, bodega, categoria: '', unidad: '' });
      b.set(doc(bodegaR, 'existenciasProyecto', artId), copia);
      b.set(doc(bodegaR, 'disponibilidad', artId), disponibleDe(copia));
    } })); });
await prueba('movimientos: Bodega solo crea entrada, salida o ajuste con números', async () => {
  await sembrarArt('ar-x');
  const con = (id, o) => lote(bodegaR, b => { ponerExistencia(b, bodegaR, 'ar-x', { cantidad: 7 }); b.update(doc(bodegaR, 'articulos', 'ar-x'), { cantidad: 7, ultimoMov: id }); b.set(doc(bodegaR, 'movimientos', id), movDe(Object.assign({ articuloId: 'ar-x', saldo: 7 }, o))); });
  await assertFails(con('mo-x1', { tipo: 'regalo' }));
  await assertFails(con('mo-x2', { cantidad: 'dos' }));
  await assertSucceeds(con('mo-x3', {})); });
await prueba('Kárdex: un movimiento no se crea suelto (sin tocar su artículo), una salida o entrada no lleva cantidad negativa ni 0, y el costo y el valor no son negativos', async () => {
  await sembrarArt('ar-y');
  await assertFails(setDoc(doc(bodegaR, 'movimientos', 'mo-y1'), movDe({ articuloId: 'ar-y' })));
  await assertFails(setDoc(doc(bodegaR, 'movimientos', 'mo-y2'), movDe({ articuloId: 'ar-y', tipo: 'salida', cantidad: 3, costoUnit: 1000000, valor: 3000000 })));
  const con = (id, delta, o) => lote(bodegaR, b => { ponerExistencia(b, bodegaR, 'ar-y', { cantidad: 5 + delta }); b.update(doc(bodegaR, 'articulos', 'ar-y'), { cantidad: 5 + delta, ultimoMov: id }); b.set(doc(bodegaR, 'movimientos', id), movDe(Object.assign({ articuloId: 'ar-y', saldo: 5 + delta }, o))); });
  await assertFails(con('mo-y3', 4, { tipo: 'salida', cantidad: -4 }));
  await assertFails(con('mo-y4', 0, { tipo: 'entrada', cantidad: 0 }));
  await assertFails(con('mo-y5', 2, { costoUnit: -1 }));
  await assertFails(con('mo-y6', 2, { valor: -100 }));
  await assertSucceeds(con('mo-y7', 2, { costoUnit: 100, valor: 200 }));
  await sembrarArt('ar-y2');
  await assertSucceeds(lote(bodegaR, b => { ponerExistencia(b, bodegaR, 'ar-y2', { cantidad: 2 }); b.update(doc(bodegaR, 'articulos', 'ar-y2'), { cantidad: 2, ultimoMov: 'mo-y8' }); b.set(doc(bodegaR, 'movimientos', 'mo-y8'), movDe({ articuloId: 'ar-y2', tipo: 'ajuste', motivo: 'conteo', cantidad: -3, saldo: 2 })); })); });
await prueba('pedidos de material: Bodega solo los entrega o los cierra y nunca cambia de quién son', async () => {
  const sol = { articulo: 'Guantes', cantidad: 1, pideUid: 'pide1', pideRol: 'profesional', estado: 'pendiente', pide: 'Persona', fecha: '2026-11-20', bodega: 'Riohacha' };
  await sembrar(async db => { await setDoc(doc(db, 'solicitudes', 'so-1'), sol); await setDoc(doc(db, 'solicitudes', 'so-2'), sol); await setDoc(doc(db, 'solicitudes', 'so-3'), Object.assign({}, sol, { estado: 'entregada' })); });
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-1'), { pideUid: 'otra-cuenta' }));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-1'), { estado: 'entregada', pideRol: 'jefe' }));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-1'), { estado: 'pendiente', motivo: 'x' }));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-1'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '' }));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-2'), { estado: 'rechazada', motivo: 'No hay' }));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-3'), { estado: 'rechazada', motivo: 'Ya estaba entregada' })); });

console.log('Las 3 bodegas en cada cosa: movimientos y pedidos de material');
await limpiar(); await cuenta('bodR', 'asistente');   // (limpiar borra también el perfil de la cuenta de Bodega: se vuelve a crear)
// Un cambio de cantidad de un artículo (artículo + su movimiento en una escritura). delta: lo que cambia la cantidad (entrada +, salida -).
const conMov = async (db, artId, id, delta, o = {}) => {
  const art = (await getDoc(doc(db, 'articulos', artId))).data();
  return lote(db, b => {
    ponerExistencia(b, db, artId, { categoria: '', unidad: '', ...art, cantidad: 10 + delta });
    b.update(doc(db, 'articulos', artId), { cantidad: 10 + delta, ultimoMov: id });
    b.set(doc(db, 'movimientos', id), movDe(Object.assign({ articuloId: artId, tipo: delta < 0 ? 'salida' : 'entrada', cantidad: Math.abs(delta), saldo: 10 + delta }, o)));
  });
};
const artB = (id, extra = {}) => sembrarArt(id, Object.assign({ cantidad: 10 }, extra));
await prueba('movimientos con bodega: sin bodega, con otra bodega que la del artículo, con una que no existe o en minúscula no pasan; la correcta sí', async () => {
  await artB('ar-mb1');
  await assertFails(conMov(bodegaR, 'ar-mb1', 'mo-mb1', 2, { bodega: undefined }));
  await assertFails(conMov(bodegaR, 'ar-mb1', 'mo-mb2', 2, { bodega: 'Guamal' }));
  await assertFails(conMov(bodegaR, 'ar-mb1', 'mo-mb3', 2, { bodega: 'Medellín' }));
  await assertFails(conMov(bodegaR, 'ar-mb1', 'mo-mb4', 2, { bodega: 'riohacha' }));
  await assertFails(conMov(bodegaR, 'ar-mb1', 'mo-mb5', 2, { bodega: 7 }));
  await assertSucceeds(conMov(bodegaR, 'ar-mb1', 'mo-mb6', 2, { bodega: 'Riohacha' })); });
await prueba('movimientos con bodega: en Guamal y en Bogotá cada uno con la bodega de su artículo', async () => {
  await artB('ar-mb2', { bodega: 'Guamal' }); await artB('ar-mb3', { bodega: 'Bogotá' });
  await assertFails(conMov(bodegaR, 'ar-mb2', 'mo-mb7', -2, { bodega: 'Bogotá' }));
  await assertSucceeds(conMov(bodegaR, 'ar-mb2', 'mo-mb8', -2, { bodega: 'Guamal' }));
  await assertFails(conMov(bodegaR, 'ar-mb3', 'mo-mb9', 2, { bodega: 'Riohacha' }));
  await assertSucceeds(conMov(bodegaR, 'ar-mb3', 'mo-mb10', 2, { bodega: 'Bogotá' })); });
await prueba('movimientos con bodega: un artículo viejo (sin campo bodega) deja pasar el movimiento con una de las 3 bodegas, pero el movimiento sin bodega no pasa', async () => {
  await sembrar(d => setDoc(doc(d, 'articulos', 'ar-mb4'), { nombre: 'Guantes', cantidad: 10, minimo: 1, maximo: 20 }));
  await assertFails(conMov(bodegaR, 'ar-mb4', 'mo-mb11', 2, { bodega: undefined }));
  await assertFails(conMov(bodegaR, 'ar-mb4', 'mo-mb12', 2, { bodega: 'Medellín' }));
  await assertSucceeds(conMov(bodegaR, 'ar-mb4', 'mo-mb13', 2, { bodega: 'Guamal' })); });
await prueba('pedido atendido desde otra bodega: «bodegaPedida» distinta pide el motivo (de 5 a 160 letras); si es la misma no hace falta', async () => {
  const salida = (id, o) => artB('ar-mb5', { bodega: 'Bogotá' }).then(() => conMov(bodegaR, 'ar-mb5', id, -3, Object.assign({ bodega: 'Bogotá', motivo: 'entrega', solicitudId: 'so-x' }, o)));
  await assertFails(salida('mo-bp1', { bodegaPedida: 'Riohacha' }));
  await assertFails(salida('mo-bp2', { bodegaPedida: 'Riohacha', motivoBodega: 'Nada' }));
  await assertFails(salida('mo-bp3', { bodegaPedida: 'Riohacha', motivoBodega: 12345 }));
  await assertFails(salida('mo-bp4', { bodegaPedida: 'Riohacha', motivoBodega: 'x'.repeat(161) }));
  await assertSucceeds(salida('mo-bp5', { bodegaPedida: 'Riohacha', motivoBodega: 'En Riohacha no hay botas: se mandaron desde Bogotá' }));
  await assertSucceeds(salida('mo-bp6', { bodegaPedida: 'Bogotá' })); });
await prueba('traslado: la otra bodega («bodegaOtra») tiene que ser una de las 3', async () => {
  await artB('ar-mb6', { bodega: 'Riohacha' });
  await assertFails(conMov(bodegaR, 'ar-mb6', 'mo-bo1', -2, { motivo: 'traslado', trasladoId: 'tr-x', bodegaOtra: 'Cali' }));
  await assertFails(conMov(bodegaR, 'ar-mb6', 'mo-bo2', -2, { motivo: 'traslado', trasladoId: 'tr-x', bodegaOtra: 'guamal' }));
  await assertSucceeds(conMov(bodegaR, 'ar-mb6', 'mo-bo3', -2, { motivo: 'traslado', trasladoId: 'tr-x', bodegaOtra: 'Guamal' })); });
await prueba('Bodega con cuenta propia no edita ni borra un movimiento (solo la Jefe de prueba)', async () => {
  await sembrar(d => setDoc(doc(d, 'movimientos', 'mo-ed'), movDe()));
  await assertFails(updateDoc(doc(bodegaR, 'movimientos', 'mo-ed'), { bodega: 'Guamal' }));
  await assertFails(updateDoc(doc(bodegaR, 'movimientos', 'mo-ed'), { motivoBodega: 'Cambiado' }));
  await assertFails(deleteDoc(doc(bodegaR, 'movimientos', 'mo-ed')));
  await assertFails(updateDoc(doc(prueba_('asistente'), 'movimientos', 'mo-ed'), { bodega: 'Guamal' }));
  await assertFails(deleteDoc(doc(prueba_('asistente'), 'movimientos', 'mo-ed'))); });
const pedidoNuevo = (uid, rol, o = {}) => sinVacios(Object.assign({ articulo: 'Botas', cantidad: 2, pideUid: uid, pideRol: rol, estado: 'pendiente', pide: 'Persona', fecha: '2026-11-20', bodega: 'Bogotá' }, o));
await prueba('crear un pedido de material: trae la bodega para la que se pide (una de las 3); sin bodega, en minúscula o con otra no pasa (persona de prueba y cuenta propia)', async () => {
  const pp = prueba_('logistica'), cp = await cuenta('pdB1', 'profesional');
  for (const [db, uid, rol, k] of [[pp, 'uid-logistica', 'logistica', 'p'], [cp, 'pdB1', 'profesional', 'c']]) {
    await assertFails(setDoc(doc(db, 'solicitudes', 'so-n1' + k), pedidoNuevo(uid, rol, { bodega: undefined })));
    await assertFails(setDoc(doc(db, 'solicitudes', 'so-n2' + k), pedidoNuevo(uid, rol, { bodega: 'bogota' })));
    await assertFails(setDoc(doc(db, 'solicitudes', 'so-n3' + k), pedidoNuevo(uid, rol, { bodega: 'Medellín' })));
    await assertFails(setDoc(doc(db, 'solicitudes', 'so-n4' + k), pedidoNuevo(uid, rol, { bodega: '' })));
    for (const b of ['Riohacha', 'Guamal', 'Bogotá']) await assertSucceeds(setDoc(doc(db, 'solicitudes', 'so-n5' + k + b), pedidoNuevo(uid, rol, { bodega: b }))); } });
await prueba('entregar un pedido desde otra bodega: «bodegaSurte» distinta de la pedida pide el motivo; la misma no; no se puede cambiar la bodega del pedido', async () => {
  const ped = (o = {}) => pedidoNuevo('x', 'profesional', Object.assign({ bodega: 'Riohacha' }, o));
  await sembrar(async d => { for (const i of ['1', '2', '3', '4', '5', '6', '7']) await setDoc(doc(d, 'solicitudes', 'so-s' + i), ped()); });
  const E = (o = {}) => Object.assign({ estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '' }, o);
  const otra = { bodegaSurte: 'Bogotá', articuloSurteId: 'ar-b1' };
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-s1'), E(otra)));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-s1'), E(Object.assign({ motivoBodega: 'Nada' }, otra))));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-s1'), E({ bodegaSurte: 'Medellín', articuloSurteId: 'ar-b1', motivoBodega: 'Se mandó desde Medellín' })));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-s1'), E(Object.assign({ motivoBodega: 'x'.repeat(161) }, otra))));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-s1'), E(Object.assign({ motivoBodega: 'En Riohacha no hay botas' }, otra))));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-s2'), E({ bodegaSurte: 'Riohacha', articuloSurteId: 'ar-b2' })));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-s3'), E({ bodega: 'Guamal' })));
  await assertFails(updateDoc(doc(bodegaR, 'solicitudes', 'so-s3'), E(Object.assign({ bodega: 'Bogotá', motivoBodega: 'Cambio de bodega' }, otra))));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-s4'), { estado: 'rechazada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: 'No hay' })); });
await prueba('quien solo pide no pone «bodegaSurte» ni cierra el pedido; el pedido viejo (sin bodega) se entrega sin motivo', async () => {
  const pide = await cuenta('pdB2', 'profesional');
  await sembrar(async d => { await setDoc(doc(d, 'solicitudes', 'so-q1'), pedidoNuevo('pdB2', 'profesional', { bodega: 'Riohacha' }));
    await setDoc(doc(d, 'solicitudes', 'so-v1'), pedidoNuevo('x', 'profesional', { bodega: undefined }));
    await setDoc(doc(d, 'solicitudes', 'so-v2'), pedidoNuevo('x', 'profesional', { bodega: undefined })); });
  await assertFails(updateDoc(doc(pide, 'solicitudes', 'so-q1'), { estado: 'entregada', entregadaPor: 'Yo', fechaEntrega: '2026-11-20', bodegaSurte: 'Bogotá', articuloSurteId: 'ar-q', motivoBodega: 'Me la di yo mismo' }));
  await assertFails(updateDoc(doc(pide, 'solicitudes', 'so-q1'), { bodegaSurte: 'Riohacha' }));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-v1'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '' }));
  await assertSucceeds(updateDoc(doc(bodegaR, 'solicitudes', 'so-v2'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '', bodegaSurte: 'Guamal', articuloSurteId: 'ar-q' })); });
await prueba('cuenta propia de Bodega: entregar un pedido de Riohacha desde Bogotá en un solo lote (pedido + artículo + movimiento + aviso)', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'articulos', 'ar-sb'), { nombre: 'Botas', unidad: 'pares', cantidad: 10, minimo: 4, maximo: 16, bodega: 'Bogotá' });
    await setDoc(doc(d, 'solicitudes', 'so-sb'), pedidoNuevo('x', 'logistica', { bodega: 'Riohacha', articulo: 'Botas', cantidad: 4 })); });
  const motivo = 'En Riohacha no hay botas: salieron de Bogotá', aviso = { para: 'logistica', titulo: 'Pedido entregado', texto: 'Tus 4 pares de botas salieron de la bodega de Bogotá.', en: '2026-11-20T10:00:00Z', modulo: 'inventario', leido: {}, deUid: 'bodR' };
  await assertFails(lote(bodegaR, b => {   // sin motivo en el pedido ni en el movimiento: no
    ponerExistencia(b, bodegaR, 'ar-sb', { nombre: 'Botas', categoria: '', bodega: 'Bogotá', cantidad: 6 });
    b.set(doc(bodegaR, 'solicitudes', 'so-sb'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '', bodegaSurte: 'Bogotá', articuloSurteId: 'ar-sb' }, { merge: true });
    b.update(doc(bodegaR, 'articulos', 'ar-sb'), { cantidad: 6, ultimoMov: 'mo-sb' });
    b.set(doc(bodegaR, 'movimientos', 'mo-sb'), movDe({ articuloId: 'ar-sb', bodega: 'Bogotá', bodegaPedida: 'Riohacha', tipo: 'salida', motivo: 'entrega', cantidad: 4, saldo: 6, solicitudId: 'so-sb' })); }));
  await assertSucceeds(lote(bodegaR, b => {
    ponerExistencia(b, bodegaR, 'ar-sb', { nombre: 'Botas', categoria: '', bodega: 'Bogotá', cantidad: 6 });
    b.set(doc(bodegaR, 'solicitudes', 'so-sb'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '', bodegaSurte: 'Bogotá', articuloSurteId: 'ar-sb', motivoBodega: motivo }, { merge: true });
    b.update(doc(bodegaR, 'articulos', 'ar-sb'), { cantidad: 6, ultimoMov: 'mo-sb' });
    b.set(doc(bodegaR, 'movimientos', 'mo-sb'), movDe({ articuloId: 'ar-sb', bodega: 'Bogotá', bodegaPedida: 'Riohacha', motivoBodega: motivo, tipo: 'salida', motivo: 'entrega', cantidad: 4, saldo: 6, solicitudId: 'so-sb' }));
    b.set(doc(bodegaR, 'avisos', 'av-sb'), aviso); })); });
await prueba('la Jefe de prueba carga TODOS los datos de ejemplo (versión actual) con las reglas nuevas, por lotes', async () => {
  globalThis.window = globalThis.window || {};
  if (!globalThis.window.DEMO) await import('../personas.js');
  if (!globalThis.window.DatosDemo) await import('../datos-demo.js');
  const datos = globalThis.window.DatosDemo.generar(new Date()), jefe = prueba_('jefe'), ops = [];
  const colsArt = ['articulos', 'existenciasProyecto', 'disponibilidad'];
  const cols = Object.keys(datos).filter(col => !colsArt.includes(col));
  for (const col of cols) for (const [id, v] of Object.entries(datos[col])) ops.push([col, id, v]);
  if (!ops.length) throw new Error('los datos de ejemplo salieron vacíos');
  if (globalThis.window.DatosDemo.VERSION !== 33) throw new Error('se esperaba DatosDemo.VERSION 33 y salió ' + globalThis.window.DatosDemo.VERSION);
  for (const m of Object.values(datos.movimientos)) if (!['Riohacha', 'Guamal', 'Bogotá'].includes(m.bodega)) throw new Error('movimiento sin bodega válida: ' + (m.articulo || ''));
  for (const m of Object.values(datos.solicitudes)) if (!['Riohacha', 'Guamal', 'Bogotá'].includes(m.bodega)) throw new Error('pedido sin bodega válida: ' + (m.articulo || ''));
  for (const col of ['vehiculos', 'novedades', 'entregas', 'tanqueos', 'reservas', 'equipos', 'hojas', 'tareasEq'])
    for (const [id, x] of Object.entries(datos[col])) if (!['Riohacha', 'Guamal', 'Bogotá'].includes(x.sede)) throw new Error(`${col}/${id} sin sede válida`);
  for (const [id, x] of Object.entries(datos.avisos)) if ('sede' in x && !['Riohacha', 'Guamal', 'Bogotá'].includes(x.sede)) throw new Error(`avisos/${id} con sede inválida: ${x.sede}`);
  const ids = Object.keys(datos.articulos);
  for (let i = 0; i < ids.length; i += 5) await assertSucceeds(lote(jefe, b => {
    for (const id of ids.slice(i, i + 5)) for (const col of colsArt) b.set(doc(jefe, col, id), datos[col][id]);
  }));
  for (let i = 0; i < ops.length; i += 450) await assertSucceeds(lote(jefe, b => ops.slice(i, i + 450).forEach(([col, id, v]) => b.set(doc(jefe, col, id), v)))); });

console.log('Revisión de seguridad, paso 7: los teléfonos con avisos ya no están en Firestore');
await limpiar();
await prueba('nadie lee, crea, cambia ni borra «suscripciones» (ahora las guarda el Worker de avisos)', async () => {
  await sembrar(db => setDoc(doc(db, 'suscripciones', 'tel-1'), { rol: 'jefe', sub: { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } } }));
  for (const db of [prueba_('jefe'), prueba_('logistica'), await cuenta('susA', 'asistente'), await cuenta('susJ', 'jefe')]) {
    await assertFails(getDoc(doc(db, 'suscripciones', 'tel-1'))); await assertFails(setDoc(doc(db, 'suscripciones', 'tel-2'), { rol: 'jefe' }));
    await assertFails(updateDoc(doc(db, 'suscripciones', 'tel-1'), { rol: 'gerente' })); await assertFails(deleteDoc(doc(db, 'suscripciones', 'tel-1'))); await assertFails(getDocs(collection(db, 'suscripciones'))); } });

console.log('Revisión de seguridad, paso 8: avisos de la campana sin suplantar');
await limpiar();
const avisoNuevo = (uid, o = {}) => Object.assign({ para: 'jefe', titulo: 'Compra por autorizar', texto: 'Alguien pide comprar botas.', en: '2026-11-20T10:00:00Z', modulo: 'inventario', leido: {}, deUid: uid }, o);
await prueba('un aviso lleva la cuenta de quien lo crea (no se escribe a nombre de otra persona)', async () => {
  const db = await cuenta('avA', 'logistica');
  await assertSucceeds(setDoc(doc(db, 'avisos', 'av-1'), avisoNuevo('avA')));
  await assertFails(setDoc(doc(db, 'avisos', 'av-2'), avisoNuevo('otra-cuenta')));
  const sin = avisoNuevo('avA'); delete sin.deUid; await assertFails(setDoc(doc(db, 'avisos', 'av-3b'), sin)); });
await prueba('las personas de prueba también: deUid es su propia cuenta', async () => {
  await assertSucceeds(setDoc(doc(prueba_('compras'), 'avisos', 'av-4'), avisoNuevo('uid-compras')));
  await assertFails(setDoc(doc(prueba_('compras'), 'avisos', 'av-5'), avisoNuevo('uid-jefe'))); });
await prueba('un aviso no lleva campos de más, ni textos enormes, ni un destino inventado, ni nace leído', async () => { const db = await cuenta('avB', 'logistica');
  await assertFails(setDoc(doc(db, 'avisos', 'av-6'), avisoNuevo('avB', { extra: 'x' })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-7'), avisoNuevo('avB', { texto: 'x'.repeat(2000) })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-8'), avisoNuevo('avB', { titulo: 'x'.repeat(500) })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-9'), avisoNuevo('avB', { para: 'todos' })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-10'), avisoNuevo('avB', { leido: { avB: true } })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-11'), avisoNuevo('avB', { modulo: 'otro' })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-12'), avisoNuevo('avB', { texto: 5 }))); });
await prueba('un aviso lleva opcionalmente sede válida (Bogotá, Riohacha o Guamal); una sede inválida se niega', async () => {
  const db = await cuenta('avS', 'logistica');
  await assertSucceeds(setDoc(doc(db, 'avisos', 'av-s1'), avisoNuevo('avS', { sede: 'Guamal' })));
  await assertSucceeds(setDoc(doc(db, 'avisos', 'av-s2'), avisoNuevo('avS', { sede: 'Riohacha' })));
  await assertSucceeds(setDoc(doc(db, 'avisos', 'av-s3'), avisoNuevo('avS', { sede: 'Bogotá' })));
  await assertSucceeds(setDoc(doc(db, 'avisos', 'av-s4'), avisoNuevo('avS')));
  await assertFails(setDoc(doc(db, 'avisos', 'av-s5'), avisoNuevo('avS', { sede: 'Cali' })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-s6'), avisoNuevo('avS', { sede: '' })));
  await assertFails(setDoc(doc(db, 'avisos', 'av-s7'), avisoNuevo('avS', { sede: 5 }))); });
await prueba('sin sesión o sin perfil nadie crea avisos, y cada quien sigue marcando solo SU «leído»', async () => {
  await assertFails(setDoc(doc(anonimo(), 'avisos', 'av-13'), avisoNuevo('x')));
  const db = await cuenta('avC', 'logistica');
  await assertSucceeds(updateDoc(doc(db, 'avisos', 'av-1'), { leido: { avC: true } }));
  await assertFails(updateDoc(doc(db, 'avisos', 'av-1'), { leido: { otro: true } }));
  await assertFails(updateDoc(doc(db, 'avisos', 'av-1'), { texto: 'cambiado' })); });

console.log('Revisión de seguridad, paso 9: las tareas de reunión son por persona');
await limpiar();
const comoPrueba = (uid, correo) => env.authenticatedContext(uid, { email: correo, email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
const otroConductor = comoPrueba('uid-cond-2', 'conductor.otro.chofer@example.com'), otroProf = comoPrueba('uid-prof-2', 'profesional.otra.persona@example.com');
const decide = (est = 'listo') => ({ estado: est, por: 'Alguien', en: '2026-11-20T10:00:00Z', motivo: '' });
await sembrar(async db => {
  await setDoc(doc(db, 'reuniones', 're-p'), { comunidad: 'X', fecha: '2026-12-01', estado: 'programada' });
  await setDoc(doc(db, 'necesidades', 'ne-v1'), { reunionId: 're-p', tipo: 'viaje', responsableRol: 'conductor', responsableCorreo: CORREOS.conductor, estado: 'pendiente', carrosId: 'ne-c1', conductor: 'Oscar' });
  await setDoc(doc(db, 'necesidades', 'ne-v2'), { reunionId: 're-p', tipo: 'viaje', responsableRol: 'conductor', responsableCorreo: 'conductor.otro.chofer@example.com', estado: 'pendiente', carrosId: 'ne-c2', conductor: 'Otro' });
  await setDoc(doc(db, 'necesidades', 'ne-c1'), { reunionId: 're-p', tipo: 'carros', responsableRol: 'jefe', estado: 'autorizado', conductor: 'Oscar', vehiculos: [] });
  await setDoc(doc(db, 'necesidades', 'ne-a1'), { reunionId: 're-p', tipo: 'asistencia', responsableRol: 'profesional', responsableCorreo: CORREOS.profesional, estado: 'pendiente' });
  await setDoc(doc(db, 'necesidades', 'ne-a2'), { reunionId: 're-p', tipo: 'asistencia', responsableRol: 'profesional', responsableCorreo: 'profesional.otra.persona@example.com', estado: 'pendiente' });
  await setDoc(doc(db, 'necesidades', 'ne-a3'), { reunionId: 're-p', tipo: 'asistencia', responsableRol: 'profesional', estado: 'pendiente' });
});
await prueba('un Profesional decide SU asistencia y no la de otro', async () => {
  await assertFails(updateDoc(doc(otroProf, 'necesidades', 'ne-a1'), decide()));
  await assertFails(updateDoc(doc(prueba_('profesional'), 'necesidades', 'ne-a2'), decide()));
  await assertSucceeds(updateDoc(doc(prueba_('profesional'), 'necesidades', 'ne-a1'), decide('no-va')));
  await assertSucceeds(updateDoc(doc(otroProf, 'necesidades', 'ne-a2'), decide())); });
await prueba('un Conductor confirma SU viaje y no el de otro (con cuenta propia tampoco)', async () => {
  await assertFails(updateDoc(doc(otroConductor, 'necesidades', 'ne-v1'), decide()));
  await assertFails(updateDoc(doc(prueba_('conductor'), 'necesidades', 'ne-v2'), decide()));
  await assertSucceeds(updateDoc(doc(prueba_('conductor'), 'necesidades', 'ne-v1'), decide()));
  const real = await cuenta('condReal', 'conductor');
  await assertFails(updateDoc(doc(real, 'necesidades', 'ne-v2'), decide()));
  await assertSucceeds(updateDoc(doc(otroConductor, 'necesidades', 'ne-v2'), decide())); });
await prueba('una tarea vieja sin persona (datos de antes) la decide cualquiera de ese rol; otro rol no', async () => {
  await assertFails(updateDoc(doc(prueba_('conductor'), 'necesidades', 'ne-a3'), decide()));
  await assertSucceeds(updateDoc(doc(prueba_('profesional'), 'necesidades', 'ne-a3'), decide())); });
await prueba('un Conductor no devuelve el viaje de otro (ni deja los carros pendientes por él)', async () => {
  await sembrar(async db => { await setDoc(doc(db, 'necesidades', 'ne-v1'), { reunionId: 're-p', tipo: 'viaje', responsableRol: 'conductor', responsableCorreo: CORREOS.conductor, estado: 'pendiente', carrosId: 'ne-c1', conductor: 'Oscar' }); });
  const devolver = (db, viaje) => lote(db, b => { b.update(doc(db, 'necesidades', viaje), { estado: 'no-va', por: 'X', en: '2026-11-20T10:00:00Z', motivo: 'No puedo' });
    b.update(doc(db, 'necesidades', 'ne-c1'), { estado: 'pendiente', conductor: '', motivo: 'No puede', devuelto: viaje }); });
  await assertFails(devolver(otroConductor, 'ne-v1'));
  await assertSucceeds(devolver(prueba_('conductor'), 'ne-v1')); });
await prueba('al devolver un viaje de 2 camionetas, el Conductor quita solo la suya en vehiculos y deja la otra vigente', async () => {
  const v1 = { vehiculoId: 've-abc123', placa: 'ABC 123', conductor: 'Oscar Farfán' }, v2 = { vehiculoId: 've-jkl012', placa: 'JKL 012', conductor: 'Rafael Ospino' };
  const cond = prueba_('conductor');
  await sembrar(async db => {
    await setDoc(doc(db, 'necesidades', 'ne-c2'), { reunionId: 're-p', tipo: 'carros', responsableRol: 'jefe', estado: 'autorizado', conductor: 'Oscar Farfán, Rafael Ospino', vehiculos: [v1, v2] });
    await setDoc(doc(db, 'necesidades', 'ne-v2a'), { reunionId: 're-p', tipo: 'viaje', responsableRol: 'conductor', responsableCorreo: CORREOS.conductor, estado: 'pendiente', carrosId: 'ne-c2', vehiculoId: 've-abc123', conductor: 'Oscar Farfán' });
  });
  // No puede dejar los mismos 2 carros ni meter un carro inventado.
  await assertFails(lote(cond, b => {
    b.update(doc(cond, 'necesidades', 'ne-v2a'), { estado: 'no-va', por: 'Oscar', en: '2026-11-20T10:00:00Z', motivo: 'Taller' });
    b.update(doc(cond, 'necesidades', 'ne-c2'), { estado: 'pendiente', conductor: 'Oscar Farfán, Rafael Ospino', vehiculos: [v1, v2], motivo: 'No puede', devuelto: 'ne-v2a' });
  }));
  await assertFails(lote(cond, b => {
    b.update(doc(cond, 'necesidades', 'ne-v2a'), { estado: 'no-va', por: 'Oscar', en: '2026-11-20T10:00:00Z', motivo: 'Taller' });
    b.update(doc(cond, 'necesidades', 'ne-c2'), { estado: 'pendiente', conductor: 'Inventado', vehiculos: [{ vehiculoId: 've-zzz', placa: 'ZZZ 999', conductor: 'Inventado' }], motivo: 'No puede', devuelto: 'ne-v2a' });
  }));
  // Quita solo su camioneta: queda Rafael vigente y pasa en Firestore (tanto persona de prueba como cuenta propia).
  await assertSucceeds(lote(cond, b => {
    b.update(doc(cond, 'necesidades', 'ne-v2a'), { estado: 'no-va', por: 'Oscar', en: '2026-11-20T10:00:00Z', motivo: 'Taller' });
    b.update(doc(cond, 'necesidades', 'ne-c2'), { estado: 'pendiente', conductor: 'Rafael Ospino', vehiculos: [v2], motivo: 'Oscar no puede: Taller', devuelto: 'ne-v2a' });
  }));
  const condReal2 = await cuenta('cond2v', 'conductor');
  await sembrar(async db => {
    await setDoc(doc(db, 'necesidades', 'ne-c2r'), { reunionId: 're-p', tipo: 'carros', responsableRol: 'jefe', estado: 'autorizado', conductor: 'Real, Rafael Ospino', vehiculos: [v1, v2] });
    await setDoc(doc(db, 'necesidades', 'ne-v2r'), { reunionId: 're-p', tipo: 'viaje', responsableRol: 'conductor', responsableCorreo: correoCuenta('cond2v'), estado: 'pendiente', carrosId: 'ne-c2r', vehiculoId: 've-abc123', conductor: 'Real' });
  });
  await assertSucceeds(lote(condReal2, b => {
    b.update(doc(condReal2, 'necesidades', 'ne-v2r'), { estado: 'no-va', por: 'Real', en: '2026-11-20T10:00:00Z', motivo: 'Taller' });
    b.update(doc(condReal2, 'necesidades', 'ne-c2r'), { estado: 'pendiente', conductor: 'Rafael Ospino', vehiculos: [v2], motivo: 'Real no puede: Taller', devuelto: 'ne-v2r' });
  })); });

console.log('Revisión de seguridad, paso 11: nombre que no se falsifica, extras por rol y cotizaciones que son fotos');
await limpiar();
const jefD = await cuenta('coordD', 'coordcompras'), gerD = await cuenta('gerD', 'gerente', { extras: ['general'] });
await prueba('quien decide una compra deja SU correo: sin él, o con el de otra persona, no se acepta', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'n-1'), compra({ historial: H1, pideRol: 'logistica' })));
  await assertFails(updateDoc(doc(jefD, 'compras', 'n-1'), { estado: 'autorizado', autoriza: 'Gerente Oscar', historial: H2 }));
  await assertFails(updateDoc(doc(jefD, 'compras', 'n-1'), { estado: 'autorizado', autoriza: 'Gerente Oscar', autorizaCorreo: correoCuenta('gerD'), historial: H2 }));
  await assertSucceeds(updateDoc(doc(jefD, 'compras', 'n-1'), { estado: 'autorizado', autoriza: 'Coordinadora', autorizaCorreo: correoCuenta('coordD'), historial: H2 })); });
await prueba('el Gerente general de la segunda firma no cambia el nombre de la Coordinadora que ya autorizó', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'n-2'), compra({ estado: 'por-gerente', autorizaJefe: 'Carolina', valorAprox: 3000000, historial: H1 })));
  await assertFails(updateDoc(doc(gerD, 'compras', 'n-2'), { estado: 'autorizado', autoriza: 'Gerente', autorizaJefe: 'Otro Nombre', autorizaCorreo: correoCuenta('gerD'), historial: H2 }));
  await assertSucceeds(updateDoc(doc(gerD, 'compras', 'n-2'), { estado: 'autorizado', autoriza: 'Gerente', autorizaCorreo: correoCuenta('gerD'), historial: H2 })); });
await prueba('marcar revisada una compra sin autorizar también deja el correo de quien la revisa', async () => {
  await sembrar(db => setDoc(doc(db, 'compras', 'n-3'), compra({ estado: 'sin-autorizar', historial: H1 })));
  await assertFails(updateDoc(doc(jefD, 'compras', 'n-3'), { revisada: true, historial: H2 }));
  await assertFails(updateDoc(doc(jefD, 'compras', 'n-3'), { revisada: true, revisadaPorCorreo: 'otra@correo-inventado.test', historial: H2 }));
  await assertSucceeds(updateDoc(doc(jefD, 'compras', 'n-3'), { revisada: true, revisadaPorCorreo: correoCuenta('coordD'), historial: H2 })); });
await prueba('el permiso extra «compra» solo vale en Bodega (un Conductor con nivel de bodega y ese extra no registra compras)', async () => {
  const falso = await cuenta('conE', 'conductor', { permisos: { inventario: 'bodega' }, extras: ['compra'] }), bueno = await cuenta('bodE', 'asistente', { extras: ['compra'] });
  const sa = uid => nueva(correoCuenta(uid), { estado: 'sin-autorizar', pideRol: 'x', revisada: false, pideUid: uid });
  await assertFails(setDoc(doc(falso, 'compras', 'ex-1'), sa('conE')));
  await assertSucceeds(setDoc(doc(bueno, 'compras', 'ex-2'), sa('bodE'))); });
await prueba('el permiso extra «actas» solo vale con el nivel de Soporte en Equipos y el rol Soporte', async () => {
  await sembrar(db => setDoc(doc(db, 'hojas', 'ac-x'), { numero: 9, revision: 'pendiente', porRol: 'equipos', persona: 'Persona Uno', cedula: '123456', equipos: [{}], otros: [], devoluciones: [] }));
  const cambio = { revision: 'ok', revisadaPor: 'X', revisadaEn: '2026-11-20', notaRevision: '' };
  const falso = await cuenta('prfA', 'profesional', { permisos: { equipos: 'soporte' }, extras: ['actas'] }), bueno = await cuenta('sopA', 'soporte', { extras: ['actas'] });
  await assertFails(updateDoc(doc(falso, 'hojas', 'ac-x'), cambio));
  await assertSucceeds(updateDoc(doc(bueno, 'hojas', 'ac-x'), cambio)); });
await prueba('las cotizaciones son fotos JPEG (no texto cualquiera ni otro tipo de archivo)', async () => { const db = prueba_('asistente');
  await assertSucceeds(setDoc(doc(db, 'compras', 'ct-1'), nueva('asistente', { pideRol: 'asistente', cotizaciones: [FOTO] })));
  await assertFails(setDoc(doc(db, 'compras', 'ct-2'), nueva('asistente', { pideRol: 'asistente', cotizaciones: ['hola'] })));
  await assertFails(setDoc(doc(db, 'compras', 'ct-3'), nueva('asistente', { pideRol: 'asistente', cotizaciones: [FOTO, 'javascript:alert(1)'] })));
  await assertFails(setDoc(doc(db, 'compras', 'ct-4'), nueva('asistente', { pideRol: 'asistente', cotizaciones: ['data:text/html;base64,PGI+'] })));
  await assertFails(setDoc(doc(db, 'compras', 'ct-5'), nueva('asistente', { pideRol: 'asistente', cotizaciones: [FOTO + 'A'.repeat(200000)] }))); });

await prueba('el Administrador no marca «Gerente general» a nadie, pero sí puede dar el nivel «coordina» (Coordinadora de compras) a una cuenta', async () => {
  const admX = await cuenta('admX', 'admin'); await cuenta('tgtX', 'colaborador');
  await assertFails(updateDoc(doc(admX, 'usuarios', 'tgtX'), { extras: ['general'] }));
  await assertSucceeds(updateDoc(doc(admX, 'usuarios', 'tgtX'), { permisos: { inventario: 'coordina' } })); });
await prueba('una cuenta con nivel «coordina» autoriza compras igual que la Coordinadora, y un Gerente con «general» puesto en la consola decide lo grande', async () => {
  const c = await cuenta('cooX', 'colaborador', { permisos: { inventario: 'coordina' } }), g = await cuenta('genX', 'gerente', { extras: ['general'] });
  await sembrar(async db => { await setDoc(doc(db, 'compras', 'cx-1'), compra({ valorAprox: 9000000 })); await setDoc(doc(db, 'compras', 'cx-2'), compra({ estado: 'por-gerente', valorAprox: 9000000 })); });
  await assertSucceeds(updateDoc(doc(c, 'compras', 'cx-1'), { autorizaCorreo: correoCuenta('cooX'), estado: 'por-gerente', autorizaJefe: 'Coordinadora', historial: H1 }));
  await assertSucceeds(updateDoc(doc(g, 'compras', 'cx-2'), { autorizaCorreo: correoCuenta('genX'), estado: 'autorizado', autoriza: 'Gerente general', historial: H1 })); });

console.log('Excel de Equipos, Carros, Reuniones y Compras: lo que sube el Excel cumple las reglas');
await limpiar();
const histE = n => Array.from({ length: n }, (_, i) => ({ fecha: '2026-11-20', tipo: 'registro', persona: 'X', nota: 'Paso ' + i, por: 'X' }));
await prueba('Equipos: el Encargado agrega un equipo en bodega y cambia fechas y observaciones con una línea de historial; la Jefe (cuenta propia) no borra ni crea (solo la Jefe de prueba)', async () => {
  const enc = await cuenta('encX', 'equipos'), jefe = await cuenta('jefEq', 'jefe');
  const nuevoEq = { serial: 'DEMO-0099', tipo: 'Portátil', marca: 'Lenovo', modelo: 'E14', estado: 'bodega', sede: 'Bogotá', asignadoA: '', asignadoCedula: '', proyecto: '', ultimoMtto: '', ultimoBackup: '', obs: '', pendientes: { mtto: false, backup: false }, historial: histE(1) };
  await assertSucceeds(setDoc(doc(enc, 'equipos', 'eq-nuevo1'), nuevoEq));
  await assertFails(setDoc(doc(jefe, 'equipos', 'eq-nuevoJ'), nuevoEq));
  await assertFails(setDoc(doc(enc, 'equipos', 'eq-nuevo2'), Object.assign({}, nuevoEq, { estado: 'asignado' })));
  await assertSucceeds(setDoc(doc(enc, 'equipos', 'eq-nuevo1'), { obs: 'Se copiaron las fotos', ultimoBackup: '2026-11-20', historial: histE(2) }, { merge: true }));
  await assertFails(setDoc(doc(enc, 'equipos', 'eq-nuevo1'), { marca: 'Otra', historial: histE(3) }, { merge: true }));
  await assertFails(deleteDoc(doc(enc, 'equipos', 'eq-nuevo1')));
  await assertFails(deleteDoc(doc(jefe, 'equipos', 'eq-nuevo1')));
  await assertSucceeds(deleteDoc(doc(prueba_('jefe'), 'equipos', 'eq-nuevo1'))); });
await prueba('Carros: Transporte crea carros nuevos solo en su sede, disponibles y sin conductor; la Jefe (cuenta propia) no crea, cambia ni elimina; la Jefe de prueba sí al sembrar', async () => {
  const jefe = await cuenta('jefVe', 'jefe'), tra = await cuenta('traVe', 'carros'), jp = prueba_('jefe');
  const ve = { placa: 'XYZ 789', marca: 'Toyota', modelo: 'Hilux', anio: 2024, color: 'Blanco', conductor: '', km: 0, soat: '2027-06-30', tecno: '2027-06-30', estado: 'disponible', historial: [{ fecha: '2026-11-20', texto: 'Se registró desde el Excel', por: 'X' }] };
  // Transporte (cuenta traVe, sede Bogotá por defecto) crea un carro nuevo: en su sede sí; en otra sede, ocupado o con conductor no.
  await assertSucceeds(setDoc(doc(tra, 'vehiculos', 've-tra123'), Object.assign({}, ve, { sede: 'Bogotá' })));
  await assertFails(setDoc(doc(tra, 'vehiculos', 've-tra124'), Object.assign({}, ve, { sede: 'Riohacha' })));
  await assertFails(setDoc(doc(tra, 'vehiculos', 've-tra125'), Object.assign({}, ve, { sede: 'Bogotá', estado: 'en-uso' })));
  await assertFails(setDoc(doc(tra, 'vehiculos', 've-tra126'), Object.assign({}, ve, { sede: 'Bogotá', conductorCorreo: 'alguien@correo-inventado.test' })));
  await assertFails(deleteDoc(doc(tra, 'vehiculos', 've-tra123')));
  await assertFails(setDoc(doc(jefe, 'vehiculos', 've-xyz789'), ve));
  await assertSucceeds(setDoc(doc(jp, 'vehiculos', 've-xyz789'), ve));
  await assertFails(setDoc(doc(jefe, 'vehiculos', 've-xyz789'), { km: 500, color: 'Gris', historial: ve.historial.concat(ve.historial) }, { merge: true }));
  await assertSucceeds(setDoc(doc(jp, 'vehiculos', 've-xyz789'), { km: 500, color: 'Gris', historial: ve.historial.concat(ve.historial) }, { merge: true }));
  await assertFails(deleteDoc(doc(tra, 'vehiculos', 've-xyz789')));
  await assertFails(deleteDoc(doc(jefe, 'vehiculos', 've-xyz789')));
  await assertSucceeds(deleteDoc(doc(jp, 'vehiculos', 've-tra123')));
  await assertSucceeds(deleteDoc(doc(jp, 'vehiculos', 've-xyz789'))); });
await prueba('Reuniones: la Jefe (cuenta propia) agrega varias reuniones con sus tareas y avisos en un solo lote; nadie más', async () => {
  const jefe = await cuenta('jefRe', 'jefe'), adm = await cuenta('admRe', 'administrativo');
  const aviso = (para, n) => ({ para, titulo: 'Reunión nueva ' + n, texto: 'X', en: '2026-11-20T10:00:00Z', modulo: 'reuniones', leido: {}, deUid: 'jefRe' });
  const nec = (rid, tipo, rol) => ({ reunionId: rid, comunidad: 'C', fechaReunion: '2030-02-10', tipo, detalle: 'X', cantidad: 0, responsableRol: rol, estado: 'pendiente', por: '', en: '', motivo: '', conductor: '', items: [], acta: null, informes: [] });
  const reu = c => ({ comunidad: c, fecha: '2030-02-10', hora: '09:30', lugar: '', asistentes: 0, jefe: 'Jefa', estado: 'programada', faltan: ['lugar', 'personas'], proyecto: 'P', correo: '', correos: [], origen: 'excel', historial: histE(2) });
  await assertSucceeds(lote(jefe, b => { for (let i = 0; i < 6; i++) { const rid = 're-x' + i; b.set(doc(jefe, 'reuniones', rid), reu('Comunidad ' + i));
    b.set(doc(jefe, 'necesidades', 'ne-x' + i + 'a'), nec(rid, 'logistica', 'logistica')); b.set(doc(jefe, 'necesidades', 'ne-x' + i + 'b'), nec(rid, 'asistencia', 'profesional')); b.set(doc(jefe, 'necesidades', 'ne-x' + i + 'c'), nec(rid, 'acta', 'administrativo'));
    b.set(doc(jefe, 'avisos', 'av-x' + i + 'a'), aviso('logistica', i)); b.set(doc(jefe, 'avisos', 'av-x' + i + 'b'), aviso('coordcompras', i)); } }));
  await assertFails(setDoc(doc(adm, 'reuniones', 're-no'), reu('No'))); });
await prueba('Compras: un lote de 100 compras nuevas de una cuenta propia (con el correo, la hora y una sola línea cada una) cabe en el límite de las reglas; nacen «pedido»', async () => {
  const db = await cuenta('colX', 'asistente');
  await assertSucceeds(lote(db, b => { for (let i = 0; i < 100; i++) b.set(doc(db, 'compras', 'cx-' + i), nueva(correoCuenta('colX'), { pide: 'Persona', pideRol: 'asistente', pideUid: 'colX', valorAprox: 1000, lineas: [{ que: 'X', cantidad: 1, unidad: 'unidades', valor: 1000, articuloId: '' }], cotizaciones: [], historial: H1 })); }));
  await assertFails(lote(db, b => { b.set(doc(db, 'compras', 'cx-malo'), nueva(correoCuenta('colX'), { pide: 'Persona', pideRol: 'asistente', pideUid: 'colX', estado: 'autorizado', autorizaCorreo: correoCuenta('colX') })); })); });

console.log('Paso 12: el límite de 1000 expresiones con CUENTAS PROPIAS (no solo personas de prueba)');
await limpiar();
const PNG = 'data:image/png;base64,iVBORw0KGgo', JPG = 'data:image/jpeg;base64,/9j/4AAQ';
await prueba('cuenta propia: pedir una compra de 5 artículos con 3 cotizaciones', async () => { const db = await cuenta('lmP', 'asistente'), l = (v, i) => linea(v, { que: 'Art ' + i });
  await assertSucceeds(setDoc(doc(db, 'compras', 'lim-1'), nueva(correoCuenta('lmP'), { pideRol: 'asistente', pideUid: 'lmP', valorAprox: 150, lineas: [l(10, 1), l(20, 2), l(30, 3), l(40, 4), l(50, 5)], cotizaciones: [FOTO, FOTO, FOTO] }))); });
await prueba('cuenta propia de Compras: registrar una compra «sin autorizar» con 5 líneas', async () => { const db = await cuenta('lmC', 'compras');
  await assertSucceeds(setDoc(doc(db, 'compras', 'lim-2'), nueva(correoCuenta('lmC'), { estado: 'sin-autorizar', pideRol: 'compras', pideUid: 'lmC', valorAprox: 15, lineas: [linea(1), linea(2), linea(3), linea(4), linea(5)], cotizaciones: [FOTO, FOTO, FOTO] }))); });
await prueba('cuenta propia de Bodega: entregar un pedido de material (pedido + artículo + movimiento)', async () => { const db = await cuenta('bodR', 'asistente');
  await sembrar(async d => { await setDoc(doc(d, 'articulos', 'ar-e'), { nombre: 'Guantes', cantidad: 9, minimo: 1, maximo: 20, bodega: 'Riohacha' });
    await setDoc(doc(d, 'solicitudes', 'so-e'), { articulo: 'Guantes', cantidad: 2, pideUid: 'x', pideRol: 'profesional', estado: 'pendiente', bodega: 'Riohacha' }); });
  await assertSucceeds(lote(db, b => { b.set(doc(db, 'solicitudes', 'so-e'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '' }, { merge: true });
    ponerExistencia(b, db, 'ar-e', { cantidad: 7, categoria: '', unidad: '' });
    b.update(doc(db, 'articulos', 'ar-e'), { cantidad: 7, ultimoMov: 'mo-e' }); b.set(doc(db, 'movimientos', 'mo-e'), movDe({ articuloId: 'ar-e', tipo: 'salida', motivo: 'entrega', cantidad: 2, saldo: 7, solicitudId: 'so-e' })); })); });
await prueba('cuenta propia de Transporte: el Conductor registra una salida (vehículo + salida con 5 fotos)', async () => { const db = await cuenta('lmV', 'conductor');
  await sembrar(db0 => setDoc(doc(db0, 'vehiculos', 've-l'), { placa: 'AAA111', estado: 'disponible', km: 1000, conductor: 'Persona', conductorCorreo: correoCuenta('lmV'), historial: H1, soat: '2027-01-01', tecno: '2027-01-01' }));
  const fotos = { frente: JPG, atras: JPG, izquierda: JPG, derecha: JPG, llantas: JPG };
  await assertSucceeds(lote(db, b => { b.update(doc(db, 'vehiculos', 've-l'), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: 'en-l' });
    b.set(doc(db, 'entregas', 'en-l'), { vehiculoId: 've-l', km: 1100, tipo: 'salida', porRol: 'conductor', fotos, revision: REV_OK, conductorCorreo: correoCuenta('lmV'), sede: 'Bogotá' }); })); });
await prueba('un carro con el SOAT o la técnico-mecánica vencidos (o sin fecha) no puede salir; el último día todavía sirve', async () => { const cond = await cuenta('lmV2', 'conductor'), tra = await cuenta('lmT2', 'carros');
  const fotos = { frente: JPG, atras: JPG, izquierda: JPG, derecha: JPG, llantas: JPG };
  const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10), ayer = new Date(Date.now() - 29 * 3600 * 1000).toISOString().slice(0, 10);
  const sale = (db, id, ent) => lote(db, b => { b.update(doc(db, 'vehiculos', id), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: ent });
    b.set(doc(db, 'entregas', ent), { vehiculoId: id, km: 1100, tipo: 'salida', porRol: db === cond ? 'conductor' : 'carros', fotos, revision: REV_OK, conductorCorreo: db === cond ? correoCuenta('lmV2') : '', sede: 'Bogotá' }); });
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-p1'), { placa: 'AAA111', estado: 'disponible', km: 1000, conductor: 'Persona', conductorCorreo: correoCuenta('lmV2'), historial: H1, soat: ayer, tecno: '2027-01-01' });
    await setDoc(doc(d, 'vehiculos', 've-p2'), { placa: 'AAA111', estado: 'disponible', km: 1000, conductor: 'Persona', conductorCorreo: correoCuenta('lmV2'), historial: H1, soat: '2027-01-01', tecno: ayer });
    await setDoc(doc(d, 'vehiculos', 've-p3'), { placa: 'AAA111', estado: 'disponible', km: 1000, conductor: 'Persona', conductorCorreo: correoCuenta('lmV2'), historial: H1, soat: hoy, tecno: hoy }); });
  await assertFails(sale(cond, 've-p1', 'en-p1'));
  await assertFails(sale(cond, 've-p2', 'en-p2'));
  await assertSucceeds(sale(cond, 've-p3', 'en-p3'));
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-p4'), { placa: 'AAA111', estado: 'disponible', km: 1000, conductor: '', conductorCorreo: '', historial: H1, soat: ayer, tecno: '2027-01-01' }); });
  await assertFails(lote(tra, b => { b.update(doc(tra, 'vehiculos', 've-p4'), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: 'en-p4' });
    b.set(doc(tra, 'entregas', 'en-p4'), { vehiculoId: 've-p4', km: 1100, tipo: 'salida', porRol: 'carros', fotos, revision: REV_OK, conductorCorreo: '', sede: 'Bogotá' }); }));
  // Poner al día los papeles y recién ahí salir sí se puede; y una llegada con papeles vencidos no se bloquea.
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-p4'), { soat: '2027-06-30', historial: H2 })); });
await prueba('cuenta propia Administrativo: registrar el acta (reunión realizada + acta lista)', async () => { const db = await cuenta('lmA', 'administrativo');
  await sembrar(async d => { await setDoc(doc(d, 'reuniones', 're-l'), { comunidad: 'X', fecha: '2020-01-01', estado: 'programada', historial: H1 });
    await setDoc(doc(d, 'necesidades', 'ne-l'), { reunionId: 're-l', tipo: 'acta', responsableRol: 'administrativo', estado: 'pendiente', fechaReunion: '2020-01-01' }); });
  await assertSucceeds(lote(db, b => { b.update(doc(db, 'reuniones', 're-l'), { estado: 'realizada', historial: H2, actaId: 'ne-l' });
    b.update(doc(db, 'necesidades', 'ne-l'), { estado: 'listo', por: 'Natalia', en: '2026-11-20', acta: { asistentes: 10 } }); })); });
await prueba('cuenta propia Encargado de equipos: entregar un equipo con su acta firmada', async () => { const db = await cuenta('lmE', 'equipos');
  await sembrar(d => setDoc(doc(d, 'equipos', 'eq-l'), { serial: 'S1', estado: 'bodega', historial: H1, asignadoA: '', asignadoCedula: '', proyecto: '' }));
  const paso = { fecha: '2026-11-20T10:00:00Z', texto: 'Entregado', por: 'Fabián', hojaId: 'ac7', tipo: 'entrega' };
  await assertSucceeds(lote(db, b => { b.update(doc(db, 'equipos', 'eq-l'), { estado: 'asignado', asignadoA: 'Persona Uno', asignadoCedula: '123456', proyecto: 'P', historial: H1.concat([paso]) });
    b.set(doc(db, 'hojas', 'ac7'), { numero: 7, porRol: 'equipos', sede: 'Bogotá', revision: 'pendiente', devoluciones: [], persona: 'Persona Uno', cedula: '123456', equipos: [{ serial: 'S1' }], otros: [], firmaPersona: PNG }); })); });
await prueba('cuenta propia de Compras informa lo que hay y cuenta propia de Profesional confirma SU asistencia', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'necesidades', 'ne-i'), { reunionId: 're-l', tipo: 'refrigerios', responsableRol: 'jefe', estado: 'pendiente', informes: [] });
    await setDoc(doc(d, 'necesidades', 'ne-as'), { reunionId: 're-l', tipo: 'asistencia', responsableRol: 'profesional', responsableCorreo: correoCuenta('lmQ'), estado: 'pendiente' }); });
  const cmp = await cuenta('lmC2', 'compras'), prof = await cuenta('lmQ', 'profesional');
  await assertSucceeds(updateDoc(doc(cmp, 'necesidades', 'ne-i'), { informes: [{ rol: 'compras', por: 'Mauricio', texto: 'Hay 12', en: '2026-11-20' }] }));
  await assertSucceeds(updateDoc(doc(prof, 'necesidades', 'ne-as'), decide())); });

console.log('Fase 9: plan de mantenimiento de cada carro (mttos)');
await limpiar();
const MT = (i, extra) => Object.assign({ id: 'mt' + i, tarea: 'Cambio de aceite ' + i, cadaKm: 5000, cadaDias: 180, ultimoKm: 40000, ultimaFecha: '2026-05-01', ultimoCosto: 0 }, extra);
const VE9 = { placa: 'AAA111', estado: 'disponible', km: 44700, conductor: '', historial: H1, soat: '2027-01-01', tecno: '2027-01-01' };
await prueba('Plan de mantenimiento: Transporte (y una Bodega a la que la Jefe le dio ese nivel) ponen y cambian el plan de un carro con una línea nueva de historial', async () => {
  const tra = await cuenta('mtTra', 'carros'), bod = await cuenta('mtBod', 'asistente', { permisos: { vehiculos: 'autoriza' } });   // Bodega ya no tiene Vehículos; con el nivel que le da la Jefe, sí
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m1'), VE9));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-m1'), { mttos: [MT(1)], historial: H2 }));
  await assertSucceeds(updateDoc(doc(bod, 'vehiculos', 've-m1'), { mttos: [MT(1, { ultimoKm: 44700, ultimaFecha: '2026-11-25', ultimoCosto: 180000 })], km: 44700, historial: H3 })); });
await prueba('Plan de mantenimiento: sin la línea nueva de historial, no pasa', async () => {
  const tra = await cuenta('mtTra2', 'carros');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m2'), VE9));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m2'), { mttos: [MT(1)] })); });
await prueba('Plan de mantenimiento: una lista de 10 tareas pasa y una de 11 no', async () => {
  const tra = await cuenta('mtTra3', 'carros');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m3'), VE9));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-m3'), { mttos: Array.from({ length: 10 }, (_, i) => MT(i)), historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m3'), { mttos: Array.from({ length: 11 }, (_, i) => MT(i)), historial: H3 })); });
await prueba('Plan de mantenimiento: cada tarea trae «cada cuántos km y días» como números (no texto ni negativos)', async () => {
  const tra = await cuenta('mtTra9', 'carros');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m9'), VE9));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m9'), { mttos: [MT(1, { cadaKm: 'mucho' })], historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m9'), { mttos: [MT(1, { cadaDias: -5 })], historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m9'), { mttos: [MT(1), MT(2, { cadaKm: null })], historial: H2 }));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-m9'), { mttos: [MT(1), MT(2, { cadaKm: 0 })], historial: H2 })); });
await prueba('Plan de mantenimiento: lo que no es una lista no pasa', async () => {
  const tra = await cuenta('mtTra4', 'carros');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m4'), VE9));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m4'), { mttos: 'cambio de aceite', historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m4'), { mttos: { a: 1 }, historial: H2 })); });
await prueba('Plan de mantenimiento: el Conductor no lo puede cambiar (ni borrarlo)', async () => {
  const con = await cuenta('mtCon', 'conductor');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m5'), Object.assign({}, VE9, { mttos: [MT(1)] })));
  await assertFails(updateDoc(doc(con, 'vehiculos', 've-m5'), { mttos: [MT(1, { ultimoKm: 44700 })], historial: H2 }));
  await assertFails(updateDoc(doc(con, 'vehiculos', 've-m5'), { mttos: [], historial: H2 })); });
await prueba('Plan de mantenimiento: quien solo consulta y la Jefe (cuenta propia) no lo cambian; la Jefe de prueba sí (con el mismo límite de 10)', async () => {
  const cons = await cuenta('mtCons', 'consulta'), jefe = await cuenta('mtJef', 'jefe'), jp = prueba_('jefe');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m6'), VE9));
  await assertFails(updateDoc(doc(cons, 'vehiculos', 've-m6'), { mttos: [MT(1)], historial: H2 }));
  await assertFails(updateDoc(doc(jefe, 'vehiculos', 've-m6'), { mttos: [MT(1)], historial: H2 }));
  await assertSucceeds(updateDoc(doc(jp, 'vehiculos', 've-m6'), { mttos: [MT(1)], historial: H2 }));
  await assertFails(updateDoc(doc(jp, 'vehiculos', 've-m6'), { mttos: Array.from({ length: 11 }, (_, i) => MT(i)), historial: H3 })); });
await prueba('Plan de mantenimiento: sigue sin poderse cambiar otro dato del carro junto con el plan (la placa)', async () => {
  const tra = await cuenta('mtTra5', 'carros');
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-m7'), VE9));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-m7'), { mttos: [MT(1)], placa: 'ZZZ999', historial: H2 })); });

console.log('Fase 10: tanqueos (combustible, con la foto del recibo)');
await limpiar();
// El carro ve-t1 es de un conductor (por defecto la cuenta «tqCon»; las demás pruebas de conductor de este bloque usan esa misma cuenta) y cada tanqueo lleva el correo de ese conductor.
const TQ = extra => Object.assign({ vehiculoId: 've-t1', placa: 'AAA111', fecha: '2026-11-25T10:00:00Z', km: 45500, galones: 12.5, valor: 160000, lleno: true, foto: JPG, por: 'Persona', porRol: 'conductor', conductorCorreo: correoCuenta('tqCon'), sede: 'Bogotá' }, extra);
const sembrarT = (dueno = correoCuenta('tqCon')) => sembrar(d => setDoc(doc(d, 'vehiculos', 've-t1'), { placa: 'AAA111', estado: 'disponible', km: 45210, conductor: 'Persona', conductorCorreo: dueno, historial: H1, soat: '2027-01-01', tecno: '2027-01-01' }));
await prueba('Tanqueos: el Conductor, Transporte (y una Bodega con el nivel) crean un tanqueo a su nombre; la Jefe (cuenta propia) y Bodega sin ese nivel no', async () => {
  await sembrarT();
  await assertSucceeds(setDoc(doc(await cuenta('tqCon', 'conductor'), 'tanqueos', 'ta-1'), TQ({ porRol: 'conductor' })));
  await assertSucceeds(setDoc(doc(await cuenta('tqTra', 'carros'), 'tanqueos', 'ta-2'), TQ({ porRol: 'carros' })));
  await assertFails(setDoc(doc(await cuenta('tqBod0', 'asistente'), 'tanqueos', 'ta-3x'), TQ({ porRol: 'asistente' })));   // Bodega ya no tiene Vehículos
  await assertSucceeds(setDoc(doc(await cuenta('tqBod', 'asistente', { permisos: { vehiculos: 'autoriza' } }), 'tanqueos', 'ta-3'), TQ({ porRol: 'asistente' })));
  await assertFails(setDoc(doc(await cuenta('tqJef', 'jefe'), 'tanqueos', 'ta-4'), TQ({ porRol: 'jefe' }))); });
await prueba('Tanqueos: las personas de prueba (Conductor y Transporte) también', async () => {
  await sembrarT(CORREOS.conductor);
  await assertSucceeds(setDoc(doc(prueba_('conductor'), 'tanqueos', 'ta-5'), TQ({ porRol: 'conductor', conductorCorreo: CORREOS.conductor })));
  await assertSucceeds(setDoc(doc(prueba_('carros'), 'tanqueos', 'ta-6'), TQ({ porRol: 'carros', conductorCorreo: CORREOS.conductor }))); });
await prueba('Tanqueos: nadie lo crea a nombre de otro rol', async () => {
  await sembrarT();
  await assertFails(setDoc(doc(await cuenta('tqCon', 'conductor'), 'tanqueos', 'ta-7'), TQ({ porRol: 'jefe' }))); });
await prueba('Tanqueos: la foto del recibo tiene que ser JPEG (una PNG, un texto cualquiera o nada no pasan)', async () => {
  await sembrarT(); const db = await cuenta('tqCon', 'conductor'), sinFoto = TQ(); delete sinFoto.foto;
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-8'), TQ({ foto: PNG })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-9'), TQ({ foto: 'hola' })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-10'), TQ({ foto: 12345 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-11'), sinFoto)); });
await prueba('Tanqueos: una foto de 400.000 caracteres o más no pasa; una de menos sí', async () => {
  await sembrarT(); const db = await cuenta('tqCon', 'conductor');
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-12'), TQ({ foto: JPG + 'A'.repeat(400000) })));
  await assertSucceeds(setDoc(doc(db, 'tanqueos', 'ta-13'), TQ({ foto: JPG + 'A'.repeat(300000) }))); });
await prueba('Tanqueos: kilometraje, galones y valor tienen que ser números dentro de lo razonable', async () => {
  await sembrarT(); const db = await cuenta('tqCon', 'conductor');
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-14'), TQ({ km: -1 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-15'), TQ({ km: '45500' })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-16'), TQ({ galones: 0 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-17'), TQ({ galones: 101 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-18'), TQ({ valor: 0 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-19'), TQ({ valor: 5000001 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-20'), TQ({ valor: 'mucho' })));
  await assertSucceeds(setDoc(doc(db, 'tanqueos', 'ta-21'), TQ({ galones: 0.5, valor: 1, km: 0 }))); });
await prueba('Tanqueos: «lleno» tiene que ser verdadero o falso', async () => {
  await sembrarT(); const db = await cuenta('tqCon', 'conductor');
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-22'), TQ({ lleno: 'si' })));
  await assertSucceeds(setDoc(doc(db, 'tanqueos', 'ta-23'), TQ({ lleno: false }))); });
await prueba('Tanqueos: un campo de más (por ejemplo «aprobado») no pasa', async () => {
  await sembrarT();
  await assertFails(setDoc(doc(await cuenta('tqCon', 'conductor'), 'tanqueos', 'ta-24'), TQ({ aprobado: true }))); });
await prueba('Tanqueos: el carro tiene que existir', async () => {
  await sembrarT();
  await assertFails(setDoc(doc(await cuenta('tqCon', 'conductor'), 'tanqueos', 'ta-25'), TQ({ vehiculoId: 've-no-existe' })));
  await assertFails(setDoc(doc(await cuenta('tqCon', 'conductor'), 'tanqueos', 'ta-26'), TQ({ vehiculoId: 123 }))); });
await prueba('Tanqueos: la placa tiene que ser la del carro y la fecha tiene que parecer una fecha (AAAA-MM-DD, con hora o sin ella)', async () => {
  await sembrarT(); const db = await cuenta('tqCon', 'conductor');
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-pl1'), TQ({ placa: 'ZZZ999' })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-pl2'), TQ({ placa: 12345 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-pl3'), TQ({ fecha: 'ayer' })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-pl4'), TQ({ fecha: 20261125 })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-pl5'), TQ({ por: 'x'.repeat(81) })));
  await assertSucceeds(setDoc(doc(db, 'tanqueos', 'ta-pl6'), TQ({ fecha: '2026-11-25' })));
  await assertSucceeds(setDoc(doc(db, 'tanqueos', 'ta-pl7'), TQ({ fecha: new Date().toISOString() }))); });
await prueba('Tanqueos: no se editan ni se borran (ni el Conductor ni Transporte ni Bodega)', async () => {
  await sembrarT(); await sembrar(d => setDoc(doc(d, 'tanqueos', 'ta-e'), TQ()));
  for (const [uid, rol] of [['tqE1', 'conductor'], ['tqE2', 'carros'], ['tqE3', 'asistente']]) { const db = await cuenta(uid, rol);
    await assertFails(updateDoc(doc(db, 'tanqueos', 'ta-e'), { valor: 1000 }));
    await assertFails(deleteDoc(doc(db, 'tanqueos', 'ta-e'))); } });
await prueba('Tanqueos: la Jefe (cuenta propia) ya no corrige ni borra uno; solo la Jefe de prueba', async () => {
  await sembrarT(); await sembrar(d => setDoc(doc(d, 'tanqueos', 'ta-j'), TQ()));
  const j = await cuenta('tqJ1', 'jefe'), jp = prueba_('jefe');
  await assertFails(updateDoc(doc(j, 'tanqueos', 'ta-j'), { valor: 150000 }));
  await assertFails(deleteDoc(doc(j, 'tanqueos', 'ta-j')));
  await assertSucceeds(updateDoc(doc(jp, 'tanqueos', 'ta-j'), { valor: 150000 }));
  await assertSucceeds(deleteDoc(doc(jp, 'tanqueos', 'ta-j'))); });
await prueba('Tanqueos: sin acceso a Vehículos (Colaborador) no lee ni crea; con «solo ver» (Consulta y Gerente) lee pero no crea', async () => {
  await sembrarT(); await sembrar(d => setDoc(doc(d, 'tanqueos', 'ta-l'), TQ()));
  const col = await cuenta('tqCol', 'colaborador'), cons = await cuenta('tqCons', 'consulta'), ger = await cuenta('tqGer', 'gerente');
  await assertFails(getDoc(doc(col, 'tanqueos', 'ta-l'))); await assertFails(setDoc(doc(col, 'tanqueos', 'ta-m'), TQ({ porRol: 'colaborador' })));
  await assertSucceeds(getDoc(doc(cons, 'tanqueos', 'ta-l'))); await assertFails(setDoc(doc(cons, 'tanqueos', 'ta-n'), TQ({ porRol: 'consulta' })));
  await assertSucceeds(getDoc(doc(ger, 'tanqueos', 'ta-l'))); await assertFails(setDoc(doc(ger, 'tanqueos', 'ta-o'), TQ({ porRol: 'gerente' }))); });
await prueba('Tanqueos: un Conductor al que la Jefe le quitó Vehículos (permiso «no») ya no lo crea ni lo lee; con «reporta» sí', async () => {
  await sembrarT(correoCuenta('tqConP')); await sembrar(d => setDoc(doc(d, 'tanqueos', 'ta-p'), TQ({ conductorCorreo: correoCuenta('tqConP') })));
  const sin = await cuenta('tqSin', 'conductor', { permisos: { vehiculos: 'no' } }), con = await cuenta('tqConP', 'colaborador', { permisos: { vehiculos: 'reporta' } });
  await assertFails(getDoc(doc(sin, 'tanqueos', 'ta-p'))); await assertFails(setDoc(doc(sin, 'tanqueos', 'ta-q'), TQ({ porRol: 'conductor' })));
  await assertSucceeds(setDoc(doc(con, 'tanqueos', 'ta-r'), TQ({ porRol: 'colaborador', conductorCorreo: correoCuenta('tqConP') }))); });
await prueba('Tanqueos: una cuenta pausada o sin el correo confirmado no crea', async () => {
  await sembrarT();
  await assertFails(setDoc(doc(await cuenta('tqPau', 'conductor', { activo: false }), 'tanqueos', 'ta-s'), TQ()));
  await sembrar(d => setDoc(doc(d, 'usuarios', 'tqNoConf'), { nombre: 'Sin Confirmar', correo: 'tqnoconf@correo-inventado.test', rol: 'conductor', codigo: 'X', activo: true, en: '2026-11-20' }));
  await assertFails(setDoc(doc(env.authenticatedContext('tqNoConf', { email: 'tqnoconf@correo-inventado.test', email_verified: false }).firestore(), 'tanqueos', 'ta-t'), TQ())); });
await prueba('Tanqueos: la Jefe de prueba carga los datos de ejemplo (sin pasar por las revisiones del formulario) en un lote grande', async () => {
  const db = prueba_('jefe');
  await assertSucceeds(lote(db, b => { for (let i = 0; i < 30; i++) b.set(doc(db, 'tanqueos', 'ta-ej-' + i), { vehiculoId: 've-ej', placa: 'ABC 123', km: i, galones: 10, valor: 100000, lleno: true, foto: JPG, por: 'Oscar', porRol: 'conductor', fecha: '2026-11-25T10:00:00Z' }); })); });
await prueba('Tanqueos: un lote de 100 tanqueos de una cuenta propia cabe en el límite de las reglas', async () => {
  await sembrarT(); const db = await cuenta('tqCon', 'conductor');
  await assertSucceeds(lote(db, b => { for (let i = 0; i < 100; i++) b.set(doc(db, 'tanqueos', 'ta-lt-' + i), TQ({ km: 45500 + i })); })); });

console.log('Fase 11: equipos (baja, verificación y compra/garantía)');
await limpiar();
const EQ11 = extra => Object.assign({ serial: 'S1', tipo: 'Portátil', marca: 'Lenovo', modelo: 'E14', estado: 'bodega', sede: 'Bogotá', asignadoA: '', asignadoCedula: '', proyecto: '', ultimoMtto: '', ultimoBackup: '', obs: '', pendientes: { mtto: false, backup: false }, historial: H1 }, extra);
const BP = extra => Object.assign({ motivo: 'danado', nota: 'No enciende y no tiene arreglo', por: 'Persona', porRol: 'equipos', en: '2026-11-25' }, extra);
const sembrarEq = (id, extra) => sembrar(d => setDoc(doc(d, 'equipos', id), EQ11(extra)));
await prueba('Baja: el Encargado pide la baja de un equipo en bodega y de uno en Recibidos, con su línea de historial', async () => {
  await sembrarEq('eq-b1'); await sembrarEq('eq-b2', { estado: 'recibido' }); const enc = await cuenta('bjEnc', 'equipos');
  await assertSucceeds(updateDoc(doc(enc, 'equipos', 'eq-b1'), { bajaPedida: BP(), historial: H2 }));
  await assertSucceeds(updateDoc(doc(enc, 'equipos', 'eq-b2'), { bajaPedida: BP({ motivo: 'obsoleto' }), historial: H2 })); });
await prueba('Baja: la persona de prueba Encargado de equipos también la pide', async () => {
  await sembrarEq('eq-b3'); await assertSucceeds(updateDoc(doc(prueba_('equipos'), 'equipos', 'eq-b3'), { bajaPedida: BP(), historial: H2 })); });
await prueba('Baja: un equipo asignado no se pide para baja (primero se recibe)', async () => {
  await sembrarEq('eq-b4', { estado: 'asignado', asignadoA: 'Persona Uno', asignadoCedula: '123456' });
  await assertFails(updateDoc(doc(await cuenta('bjEnc2', 'equipos'), 'equipos', 'eq-b4'), { bajaPedida: BP(), historial: H2 })); });
await prueba('Baja: el motivo tiene que ser uno de los 4, la nota de 5 a 200 letras y no puede haber campos de más', async () => {
  await sembrarEq('eq-b5'); const enc = await cuenta('bjEnc3', 'equipos');
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b5'), { bajaPedida: BP({ motivo: 'me dio pereza' }), historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b5'), { bajaPedida: BP({ nota: 'no' }), historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b5'), { bajaPedida: BP({ nota: 'x'.repeat(201) }), historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b5'), { bajaPedida: BP({ aprobada: true }), historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b5'), { bajaPedida: 'dañado', historial: H2 }));
  await assertSucceeds(updateDoc(doc(enc, 'equipos', 'eq-b5'), { bajaPedida: BP({ nota: 'x'.repeat(200) }), historial: H2 })); });
await prueba('Baja: sin la línea nueva de historial, o junto con otro dato, no pasa', async () => {
  await sembrarEq('eq-b6'); const enc = await cuenta('bjEnc4', 'equipos');
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b6'), { bajaPedida: BP() }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b6'), { bajaPedida: BP(), obs: 'otra cosa', historial: H2 })); });
await prueba('Baja: el Encargado no la aprueba (no pone el estado «baja»), ni quita la solicitud, ni pide otra encima', async () => {
  await sembrarEq('eq-b7', { bajaPedida: BP() }); const enc = await cuenta('bjEnc5', 'equipos');
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b7'), { estado: 'baja', bajaPor: 'Persona', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b7'), { bajaPedida: null, historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-b7'), { bajaPedida: BP({ nota: 'otra nota distinta' }), historial: H2 })); });
await prueba('Baja: Soporte intenta dar de baja (pedirla o aprobarla) y falla; Compras y el Gerente tampoco', async () => {
  await sembrarEq('eq-b8'); await sembrarEq('eq-b9', { bajaPedida: BP() });
  const sop = await cuenta('bjSop', 'soporte'), ger = await cuenta('bjGer', 'gerente');
  await assertFails(updateDoc(doc(sop, 'equipos', 'eq-b8'), { bajaPedida: BP({ porRol: 'soporte' }), historial: H2 }));
  await assertFails(updateDoc(doc(sop, 'equipos', 'eq-b9'), { estado: 'baja', bajaPor: 'Persona', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(ger, 'equipos', 'eq-b9'), { estado: 'baja', bajaPor: 'Persona', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(await cuenta('bjCom', 'compras'), 'equipos', 'eq-b8'), { bajaPedida: BP({ porRol: 'compras' }), historial: H2 })); });
await prueba('Baja: la Jefe aprueba lo pedido (estado «baja», fecha y quién la aprobó, con su línea de historial)', async () => {
  await sembrarEq('eq-c1', { bajaPedida: BP() }); const jef = await cuenta('bjJef', 'jefe');
  await assertSucceeds(updateDoc(doc(jef, 'equipos', 'eq-c1'), { estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 })); });
await prueba('Baja: la Jefe no cambia lo que pidió el Encargado al aprobarla, ni aprueba sin fecha, ni uno asignado', async () => {
  await sembrarEq('eq-c2', { bajaPedida: BP() }); await sembrarEq('eq-c3', { estado: 'asignado', asignadoA: 'Persona Uno', bajaPedida: BP() }); const jef = await cuenta('bjJef2', 'jefe');
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-c2'), { estado: 'baja', bajaPedida: BP({ motivo: 'robado' }), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-c2'), { estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: 'ayer', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-c3'), { estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 })); });
await prueba('Baja: la Jefe (cuenta propia) ya no da baja directa sin solicitud del Encargado (solo aprueba una baja ya pedida)', async () => {
  await sembrarEq('eq-d1'); await sembrarEq('eq-d2'); const jef = await cuenta('bjJef3', 'jefe');
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-d1'), { estado: 'baja', bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-d1'), { estado: 'baja', bajaPedida: BP({ nota: 'ok' }), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-d2'), { estado: 'baja', bajaPedida: BP({ porRol: 'jefe' }), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 })); });
await prueba('Baja: tras no aprobar una solicitud (bajaPedida queda en null), la Jefe tampoco puede darla de baja directa', async () => {
  await sembrarEq('eq-d3', { bajaPedida: null }); const jef = await cuenta('bjJef3b', 'jefe');
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-d3'), { estado: 'baja', bajaPedida: null, bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-d3'), { estado: 'baja', bajaPedida: BP({ porRol: 'jefe' }), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 })); });
await prueba('Actas: al corregir un acta con problema el Encargado deja vacía la nota de la revisión (y no puede dejarle otra)', async () => {
  await sembrar(db => setDoc(doc(db, 'hojas', 'ac-nota'), { numero: 11, revision: 'problema', notaRevision: 'La cédula no coincide', revisadaPor: 'Ángel', revisadaEn: '2026-11-20', porRol: 'equipos', persona: 'Persona Uno', cedula: '123456', proyecto: 'P', codigoProyecto: 'P1', equipos: [{}], otros: [], devoluciones: [], firmaPersona: PNG }));
  const enc = await cuenta('encNota', 'equipos');
  const corr = nota => ({ persona: 'Persona Uno', cedula: '123457', proyecto: 'P', codigoProyecto: 'P1', firmaPersona: PNG, revision: 'pendiente', revisadaPor: '', revisadaEn: '', notaRevision: nota });
  await assertFails(updateDoc(doc(enc, 'hojas', 'ac-nota'), corr('sigue el problema')));
  await assertSucceeds(updateDoc(doc(enc, 'hojas', 'ac-nota'), corr(''))); });
await prueba('Baja: lo pedido o lo dado de baja directo lleva el rol de quien lo hace (nadie se anota como otro rol)', async () => {
  await sembrarEq('eq-g1'); await sembrarEq('eq-g2'); await sembrarEq('eq-g3');
  const enc = await cuenta('bjEnc8', 'equipos'), jef = await cuenta('bjJef6', 'jefe');
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g1'), { bajaPedida: BP({ porRol: 'jefe' }), historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-g2'), { estado: 'baja', bajaPedida: BP({ porRol: 'equipos' }), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 }));
  await assertSucceeds(updateDoc(doc(enc, 'equipos', 'eq-g3'), { bajaPedida: BP({ porRol: 'equipos' }), historial: H2 })); });
await prueba('Baja: un equipo con la baja pedida no se entrega (su solicitud quedaría colgada); uno sin baja pedida sí', async () => {
  await sembrarEq('eq-h1', { bajaPedida: BP() }); await sembrarEq('eq-h2'); const enc = await cuenta('bjEnc9', 'equipos');
  const paso = hojaId => ({ fecha: '2026-11-20T10:00:00Z', texto: 'Entregado', por: 'Fabián', hojaId, tipo: 'entrega' });
  const hoja = n => ({ numero: n, porRol: 'equipos', sede: 'Bogotá', revision: 'pendiente', devoluciones: [], persona: 'Persona Uno', cedula: '123456', equipos: [{ serial: 'S1' }], otros: [], firmaPersona: PNG });
  const entrega = id => ({ estado: 'asignado', asignadoA: 'Persona Uno', asignadoCedula: '123456', proyecto: 'P', historial: H1.concat([paso(id)]) });
  await assertFails(lote(enc, b => { b.update(doc(enc, 'equipos', 'eq-h1'), entrega('ac81')); b.set(doc(enc, 'hojas', 'ac81'), hoja(81)); }));
  await assertSucceeds(lote(enc, b => { b.update(doc(enc, 'equipos', 'eq-h2'), entrega('ac82')); b.set(doc(enc, 'hojas', 'ac82'), hoja(82)); })); });
await prueba('Baja: la Jefe puede no aprobar (quita la solicitud con su línea de historial); el Encargado no', async () => {
  await sembrarEq('eq-e1', { bajaPedida: BP() }); await sembrarEq('eq-e2', { bajaPedida: BP() });
  await assertSucceeds(updateDoc(doc(await cuenta('bjJef4', 'jefe'), 'equipos', 'eq-e1'), { bajaPedida: null, historial: H2 }));
  await assertFails(updateDoc(doc(await cuenta('bjEnc6', 'equipos'), 'equipos', 'eq-e2'), { bajaPedida: null, historial: H2 })); });
await prueba('Baja: un equipo de baja ya no se mueve: ni el Encargado (volverlo a bodega, cambiar datos) ni la Jefe (quitarle la baja)', async () => {
  await sembrarEq('eq-f1', { estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25' });
  const enc = await cuenta('bjEnc7', 'equipos'), jef = await cuenta('bjJef5', 'jefe');
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-f1'), { estado: 'bodega', historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-f1'), { obs: 'lo arreglé', historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-f1'), { proveedor: 'Otro', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-f1'), { bajaPedida: null, historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-f1'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona' })); });
await prueba('Verificar: Soporte deja la fecha y quién verificó, sin tocar nada más (la Jefe ya no verifica)', async () => {
  await sembrarEq('eq-v1'); await sembrarEq('eq-v2');
  await assertSucceeds(updateDoc(doc(await cuenta('vrSop', 'soporte'), 'equipos', 'eq-v1'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona Soporte' }));
  await assertFails(updateDoc(doc(await cuenta('vrJef', 'jefe'), 'equipos', 'eq-v2'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona Jefe' })); });
await prueba('Verificar: la persona de prueba de Soporte también', async () => {
  await sembrarEq('eq-v3'); await assertSucceeds(updateDoc(doc(prueba_('soporte'), 'equipos', 'eq-v3'), { verificadoEn: '2026-11-25', verificadoPor: 'Ángel' })); });
await prueba('Verificar: con una fecha mala, con otro dato junto (el estado, la baja) o por quien no es Soporte ni la Jefe, no pasa', async () => {
  await sembrarEq('eq-v4'); const sop = await cuenta('vrSop2', 'soporte');
  await assertFails(updateDoc(doc(sop, 'equipos', 'eq-v4'), { verificadoEn: 'hoy', verificadoPor: 'Persona' }));
  await assertFails(updateDoc(doc(sop, 'equipos', 'eq-v4'), { verificadoEn: '2026-11-25', verificadoPor: 'x'.repeat(81) }));
  await assertFails(updateDoc(doc(sop, 'equipos', 'eq-v4'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona', estado: 'asignado' }));
  await assertFails(updateDoc(doc(sop, 'equipos', 'eq-v4'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona', obs: 'cambio' }));
  await assertFails(updateDoc(doc(await cuenta('vrEnc', 'equipos'), 'equipos', 'eq-v4'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona' }));
  await assertFails(updateDoc(doc(await cuenta('vrCol', 'colaborador'), 'equipos', 'eq-v4'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona' }));
  await assertFails(updateDoc(doc(await cuenta('vrGer', 'gerente'), 'equipos', 'eq-v4'), { verificadoEn: '2026-11-25', verificadoPor: 'Persona' })); });
await prueba('Verificar: un lote de 100 equipos de una cuenta propia de Soporte cabe en el límite de las reglas', async () => {
  await sembrar(async d => { for (let i = 0; i < 100; i++) await setDoc(doc(d, 'equipos', 'eq-vl' + i), EQ11({ serial: 'VL' + i })); });
  const sop = await cuenta('vrSop3', 'soporte');
  await assertSucceeds(lote(sop, b => { for (let i = 0; i < 100; i++) b.update(doc(sop, 'equipos', 'eq-vl' + i), { verificadoEn: '2026-11-25', verificadoPor: 'Persona Soporte' }); })); });
await prueba('Compra y garantía: el Encargado anota fecha de compra, garantía, proveedor y costo, con su línea de historial', async () => {
  await sembrarEq('eq-g1'); const enc = await cuenta('cgEnc', 'equipos');
  await assertSucceeds(updateDoc(doc(enc, 'equipos', 'eq-g1'), { fechaCompra: '2025-01-10', garantiaHasta: '2027-01-10', proveedor: 'Tecnoventas Ejemplo', costo: 3200000, historial: H2 }));
  await assertSucceeds(updateDoc(doc(enc, 'equipos', 'eq-g1'), { fechaCompra: '', garantiaHasta: '', proveedor: '', costo: 0, historial: H3 })); });
await prueba('Compra y garantía: fechas mal escritas, costo negativo o con letras, proveedor larguísimo y sin historial, no pasan', async () => {
  await sembrarEq('eq-g2'); const enc = await cuenta('cgEnc2', 'equipos');
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { fechaCompra: 'ayer', historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { garantiaHasta: '10/01/2027', historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { costo: -1, historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { costo: 'caro', historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { costo: 2000000000, historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { proveedor: 'x'.repeat(61), historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { proveedor: 123, historial: H2 }));
  await assertFails(updateDoc(doc(enc, 'equipos', 'eq-g2'), { costo: 100000 })); });
await prueba('Compra y garantía: Soporte no la cambia; al registrar un equipo nuevo se puede anotar (y un costo negativo no pasa)', async () => {
  await sembrarEq('eq-g3');
  await assertFails(updateDoc(doc(await cuenta('cgSop', 'soporte'), 'equipos', 'eq-g3'), { costo: 100, historial: H2 }));
  const enc = await cuenta('cgEnc3', 'equipos');
  await assertSucceeds(setDoc(doc(enc, 'equipos', 'eq-nuevo9'), EQ11({ serial: 'NUEVO9', fechaCompra: '2026-11-01', garantiaHasta: '2027-11-01', proveedor: 'Equipos del Caribe Ejemplo', costo: 1500000 })));
  await assertFails(setDoc(doc(enc, 'equipos', 'eq-nuevo8'), EQ11({ serial: 'NUEVO8', costo: -5 })));
  await assertFails(setDoc(doc(enc, 'equipos', 'eq-nuevo7'), EQ11({ serial: 'NUEVO7', fechaCompra: 'mañana' }))); });
await prueba('Baja: la Jefe de prueba carga los datos de ejemplo con equipos de baja sin pasar por las revisiones', async () => {
  const db = prueba_('jefe'); await assertSucceeds(setDoc(doc(db, 'equipos', 'eq-ej1'), EQ11({ serial: 'EJ1', estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25' }))); });
await prueba('Baja: un lote de 100 equipos dados de baja por una cuenta propia de la Jefe cabe en el límite de las reglas', async () => {
  await sembrar(async d => { for (let i = 0; i < 100; i++) await setDoc(doc(d, 'equipos', 'eq-bl' + i), EQ11({ serial: 'BL' + i, bajaPedida: BP() })); });
  const jef = await cuenta('bjJef6', 'jefe');
  await assertSucceeds(lote(jef, b => { for (let i = 0; i < 100; i++) b.update(doc(jef, 'equipos', 'eq-bl' + i), { estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: '2026-11-25', historial: H2 }); })); });

console.log('Fase 13: código del artículo y fecha del último conteo');
await limpiar();
const AR13 = extra => Object.assign({ nombre: 'Guantes', categoria: 'EPP', unidad: 'pares', cantidad: 0, minimo: 2, maximo: 10, ubicacion: 'Estante A1', costo: 12000, proveedor: 'Ferretería', bodega: 'Riohacha' }, extra);
await prueba('Código: Bodega crea un artículo con código de 3 a 30 letras o números en mayúscula, o sin código', async () => {
  const bod = await cuenta('cdBod', 'asistente');
  await assertSucceeds(crearArticulo(bod, 'ar-cd1', AR13({ codigo: 'BOT042' })));
  await assertSucceeds(crearArticulo(bod, 'ar-cd2', AR13({ codigo: 'ABC' })));
  await assertSucceeds(crearArticulo(bod, 'ar-cd3', AR13({ codigo: '7'.repeat(30) })));
  await assertSucceeds(crearArticulo(bod, 'ar-cd4', AR13({ codigo: '' })));
  await assertSucceeds(crearArticulo(bod, 'ar-cd5', AR13())); });
await prueba('Código: en minúscula, con guion, con espacio, muy corto, muy largo o que no es texto, no pasa', async () => {
  const bod = await cuenta('cdBod2', 'asistente');
  for (const [i, c] of [['a', 'bot042'], ['b', 'BOT-042'], ['c', 'BOT 042'], ['d', 'AB'], ['e', '7'.repeat(31)], ['f', 12345], ['g', 'ÑANDÚ1']]) await assertFails(crearArticulo(bod, 'ar-cx' + i, AR13({ codigo: c }))); });
await prueba('Código y último conteo: Bodega los pone y los cambia en un artículo que ya existe (sin tocar la cantidad)', async () => {
  await sembrar(d => setDoc(doc(d, 'articulos', 'ar-cd6'), AR13({ cantidad: 5 })));
  const bod = await cuenta('cdBod3', 'asistente');
  const editar = datos => lote(bod, b => {
    b.update(doc(bod, 'articulos', 'ar-cd6'), datos);
    ponerExistencia(b, bod, 'ar-cd6', AR13({ cantidad: 5, ...datos }));
  });
  await assertFails(updateDoc(doc(bod, 'articulos', 'ar-cd6'), { codigo: 'GUA001' }));
  await assertSucceeds(editar({ codigo: 'GUA001' }));
  await assertSucceeds(updateDoc(doc(bod, 'articulos', 'ar-cd6'), { ultimoConteo: '2026-11-25' }));
  await assertSucceeds(editar({ codigo: '', ultimoConteo: '' })); });
await prueba('Código y último conteo: con formato malo no pasan (código con guion, fecha «ayer» o con otro formato, fecha que no es texto)', async () => {
  await sembrar(d => setDoc(doc(d, 'articulos', 'ar-cd7'), AR13({ cantidad: 5 })));
  const bod = await cuenta('cdBod4', 'asistente');
  await assertFails(updateDoc(doc(bod, 'articulos', 'ar-cd7'), { codigo: 'GUA-001' }));
  await assertFails(updateDoc(doc(bod, 'articulos', 'ar-cd7'), { ultimoConteo: 'ayer' }));
  await assertFails(updateDoc(doc(bod, 'articulos', 'ar-cd7'), { ultimoConteo: '25/11/2026' }));
  await assertFails(updateDoc(doc(bod, 'articulos', 'ar-cd7'), { ultimoConteo: 20261125 })); });
await prueba('Código y último conteo: quien no maneja la bodega (Conductor, Colaborador, Gerente, Consulta) no los cambia', async () => {
  await sembrar(d => setDoc(doc(d, 'articulos', 'ar-cd8'), AR13({ cantidad: 5 })));
  for (const [uid, rol] of [['cdCon', 'conductor'], ['cdCol', 'colaborador'], ['cdGer', 'gerente'], ['cdCons', 'consulta']]) { const db = await cuenta(uid, rol);
    await assertFails(updateDoc(doc(db, 'articulos', 'ar-cd8'), { codigo: 'HACK01' }));
    await assertFails(updateDoc(doc(db, 'articulos', 'ar-cd8'), { ultimoConteo: '2026-11-25' })); } });
await prueba('Conteo con diferencia: la cantidad cambia junto con su movimiento y la fecha del último conteo; sin el movimiento no pasa', async () => {
  await sembrar(d => setDoc(doc(d, 'articulos', 'ar-cd9'), AR13({ cantidad: 5 })));
  const bod = await cuenta('cdBod5', 'asistente');
  await assertFails(updateDoc(doc(bod, 'articulos', 'ar-cd9'), { cantidad: 3, ultimoConteo: '2026-11-25' }));
  await assertSucceeds(lote(bod, b => { b.update(doc(bod, 'articulos', 'ar-cd9'), { cantidad: 3, ultimoMov: 'mo-cd9', ultimoConteo: '2026-11-25' });
    ponerExistencia(b, bod, 'ar-cd9', AR13({ cantidad: 3 }));
    b.set(doc(bod, 'movimientos', 'mo-cd9'), movDe({ articuloId: 'ar-cd9', tipo: 'ajuste', motivo: 'conteo', cantidad: -2, saldo: 3 })); })); });
await prueba('Conteo: un lote de 100 artículos que cuadran (solo la fecha del conteo) de una cuenta propia de Bodega cabe en el límite de las reglas', async () => {
  await sembrar(async d => { for (let i = 0; i < 100; i++) await setDoc(doc(d, 'articulos', 'ar-lc' + i), AR13({ nombre: 'Art ' + i, cantidad: 4 })); });
  const bod = await cuenta('cdBod6', 'asistente');
  await assertSucceeds(lote(bod, b => { for (let i = 0; i < 100; i++) b.set(doc(bod, 'articulos', 'ar-lc' + i), { ultimoConteo: '2026-11-25' }, { merge: true }); })); });
await prueba('Código: la Jefe de prueba carga los datos de ejemplo con códigos sin pasar por las revisiones', async () => {
  await assertSucceeds(crearArticulo(prueba_('jefe'), 'ar-ej9', AR13({ cantidad: 4, codigo: '7700000000013', ultimoConteo: '2026-10-11' }))); });

console.log('Fase 12: proveedores');
await limpiar();
const PV = (rol, o = {}) => Object.assign({ nombre: 'Ferretería El Faro', nit: '900000001-2', contacto: 'Marta Ejemplo', telefono: '300 000 0001', correo: 'ventas.elfaro@example.com', nota: 'Entrega en 2 días', por: 'Persona de prueba', porRol: rol, en: '2026-11-25' }, o);
await prueba('Proveedores: Compras crea un proveedor (completo, o solo con el nombre y sin NIT)', async () => {
  const com = await cuenta('pvCom1', 'compras');
  await assertSucceeds(setDoc(doc(com, 'proveedores', 'pv-elfaro'), PV('compras')));
  await assertSucceeds(setDoc(doc(com, 'proveedores', 'pv-aguaclara'), { nombre: 'Distribuidora Agua Clara', nit: '', contacto: '', telefono: '', correo: '', nota: '', por: 'Persona de prueba', porRol: 'compras', en: '2026-11-25' })); });
await prueba('Proveedores: Bodega con el extra «compra» también los crea; la Jefe (cuenta propia) y Bodega sin el extra, no', async () => {
  await assertFails(setDoc(doc(await cuenta('pvJef1', 'jefe'), 'proveedores', 'pv-jefe1'), PV('jefe', { nombre: 'Papelería Central', nit: '900000003-7' })));
  await assertSucceeds(setDoc(doc(await cuenta('pvBod1', 'asistente', { extras: ['compra'] }), 'proveedores', 'pv-bodega1'), PV('asistente', { nombre: 'Tecnoventas Ejemplo S. A. S.', nit: '900000011-6' })));
  await assertFails(setDoc(doc(await cuenta('pvBod2', 'asistente'), 'proveedores', 'pv-bodega2'), PV('asistente', { nombre: 'Otro proveedor', nit: '' }))); });
await prueba('Proveedores: la Coordinadora, el Financiero, el Gerente, el Conductor, el Colaborador y Consulta no los crean', async () => {
  for (const [uid, rol] of [['pvCoo', 'coordcompras'], ['pvFin', 'financiero'], ['pvGer', 'gerente'], ['pvCon', 'conductor'], ['pvCol', 'colaborador'], ['pvCons', 'consulta']])
    await assertFails(setDoc(doc(await cuenta(uid, rol), 'proveedores', 'pv-x' + uid.toLowerCase()), PV(rol))); });
await prueba('Proveedores: sin nombre, con nombre de una letra o de más de 80, no pasan', async () => {
  const com = await cuenta('pvCom2', 'compras');
  for (const [i, n] of [['a', ''], ['b', 'X'], ['c', 'N'.repeat(81)], ['d', 12345]]) await assertFails(setDoc(doc(com, 'proveedores', 'pv-nom' + i), PV('compras', { nombre: n })));
  await assertSucceeds(setDoc(doc(com, 'proveedores', 'pv-nome'), PV('compras', { nombre: 'N'.repeat(80), nit: '' }))); });
await prueba('Proveedores: un NIT mal escrito (sin guion, con puntos, con dos dígitos al final o con letras) no pasa', async () => {
  const com = await cuenta('pvCom3', 'compras');
  for (const [i, nit] of [['a', '9000000012'], ['b', '900.000.001-2'], ['c', '900000001-12'], ['d', '9000-2'], ['e', 'ABC-1'], ['f', 900000001]]) await assertFails(setDoc(doc(com, 'proveedores', 'pv-nit' + i), PV('compras', { nit })));
  await assertSucceeds(setDoc(doc(com, 'proveedores', 'pv-nitg'), PV('compras', { nombre: 'Nit de quince', nit: '123456789012345-0' }))); });
await prueba('Proveedores: un correo sin arroba, un texto muy largo o un campo de más no pasan', async () => {
  const com = await cuenta('pvCom4', 'compras');
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-cor1'), PV('compras', { correo: 'ventas.elfaro' })));
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-cor2'), PV('compras', { nota: 'x'.repeat(201) })));
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-cor3'), PV('compras', { telefono: '3'.repeat(26) })));
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-cor4'), PV('compras', { contacto: 'c'.repeat(61) })));
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-cor5'), PV('compras', { activo: true }))); });
await prueba('Proveedores: no se pone a nombre de otro rol, con otra fecha rara ni con un código que no es pv-…', async () => {
  const com = await cuenta('pvCom5', 'compras');
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-rol1'), PV('jefe')));
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-rol2'), PV('compras', { en: 'ayer' })));
  await assertFails(setDoc(doc(com, 'proveedores', 'PV-ROL3'), PV('compras')));
  await assertFails(setDoc(doc(com, 'proveedores', 'xx-rol4'), PV('compras')));
  await assertFails(setDoc(doc(com, 'proveedores', 'pv-ab'), PV('compras'))); });
await prueba('Proveedores: los ven Compras, la Coordinadora, Bodega, el Financiero, el Gerente, la Jefe y el Administrador; no los ven el Conductor, Consulta ni quien está sin acceso al inventario', async () => {
  await sembrar(d => setDoc(doc(d, 'proveedores', 'pv-lee1'), PV('compras')));
  for (const [uid, rol] of [['pvL1', 'compras'], ['pvL2', 'coordcompras'], ['pvL3', 'asistente'], ['pvL4', 'financiero'], ['pvL5', 'gerente'], ['pvL6', 'jefe'], ['pvL7', 'admin']]) await assertSucceeds(getDoc(doc(await cuenta(uid, rol), 'proveedores', 'pv-lee1')));
  for (const [uid, rol] of [['pvN1', 'conductor'], ['pvN2', 'consulta'], ['pvN3', 'colaborador'], ['pvN4', 'carros'], ['pvN5', 'logistica']]) await assertFails(getDoc(doc(await cuenta(uid, rol), 'proveedores', 'pv-lee1')));
  await assertFails(getDoc(doc(await cuenta('pvN6', 'compras', { permisos: { inventario: 'no' } }), 'proveedores', 'pv-lee1')));
  await assertFails(getDoc(doc(anonimo(), 'proveedores', 'pv-lee1')));
  await assertSucceeds(getDocs(collection(prueba_('compras'), 'proveedores'))); });
await prueba('Proveedores: Compras cambia el nombre, el NIT, el contacto, el teléfono, el correo y la nota; no quién lo creó ni cuándo', async () => {
  await sembrar(d => setDoc(doc(d, 'proveedores', 'pv-ed1'), PV('compras')));
  const com = await cuenta('pvCom6', 'compras');
  await assertSucceeds(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { nombre: 'Ferretería El Faro S. A. S.', nit: '900000003-7', contacto: 'Luis Ejemplo', telefono: '300 000 0003', correo: 'otro.elfaro@example.com', nota: '' }));
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { por: 'Otra persona' }));
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { porRol: 'jefe' }));
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { en: '2020-01-01' }));
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { activo: false })); });
await prueba('Proveedores: al cambiarlo, el NIT y el correo siguen con su formato (nada de dejar un nombre vacío)', async () => {
  const com = await cuenta('pvCom7', 'compras');
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { nit: '123' }));
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { correo: 'sin-arroba' }));
  await assertFails(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { nombre: '' }));
  await assertSucceeds(updateDoc(doc(com, 'proveedores', 'pv-ed1'), { nit: '' })); });
await prueba('Proveedores: la Coordinadora, el Financiero, el Gerente y Bodega sin el extra no los cambian', async () => {
  for (const [uid, rol] of [['pvE1', 'coordcompras'], ['pvE2', 'financiero'], ['pvE3', 'gerente'], ['pvE4', 'asistente']]) await assertFails(updateDoc(doc(await cuenta(uid, rol), 'proveedores', 'pv-ed1'), { nota: 'cambiada' }));
  await assertSucceeds(updateDoc(doc(await cuenta('pvE5', 'asistente', { extras: ['compra'] }), 'proveedores', 'pv-ed1'), { nota: 'la cambia Bodega con el extra' })); });
await prueba('Proveedores: solo la Jefe de prueba los borra (la Jefe con cuenta propia no)', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'proveedores', 'pv-bo1'), PV('compras')); await setDoc(doc(d, 'proveedores', 'pv-bo2'), PV('compras')); });
  await assertFails(deleteDoc(doc(await cuenta('pvB1', 'compras'), 'proveedores', 'pv-bo1')));
  await assertFails(deleteDoc(doc(await cuenta('pvB2', 'asistente', { extras: ['compra'] }), 'proveedores', 'pv-bo1')));
  await assertFails(deleteDoc(doc(await cuenta('pvB3', 'jefe'), 'proveedores', 'pv-bo1')));
  await assertSucceeds(deleteDoc(doc(prueba_('jefe'), 'proveedores', 'pv-bo2'))); });
await prueba('Proveedores: la Jefe de prueba carga los datos de ejemplo sin pasar por las revisiones', async () => {
  await assertSucceeds(setDoc(doc(prueba_('jefe'), 'proveedores', 'pv-elfaro2'), { nombre: 'Ferretería El Faro', nit: '900000001-2', contacto: 'Marta Ejemplo', telefono: '300 000 0001', correo: 'ventas.elfaro@example.com', nota: '', por: 'Fredy Torres', porRol: 'compras', en: '2026-08-07' })); });
await prueba('Compra con proveedor: Compras registra la compra con el id de un proveedor que ya existe', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'proveedores', 'pv-existe'), PV('compras')); await setDoc(doc(d, 'compras', 'co-pv1'), compra({ estado: 'autorizado' })); });
  await assertSucceeds(updateDoc(doc(await cuenta('pvC1', 'compras'), 'compras', 'co-pv1'), { estado: 'comprado', proveedor: 'Ferretería El Faro', proveedorId: 'pv-existe', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', compradaPorCorreo: correoCuenta('pvC1'), historial: H1 })); });
await prueba('Compra con proveedor: con un id que no existe, o que no es pv-…, no pasa', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'compras', 'co-pv2'), compra({ estado: 'autorizado' })); await setDoc(doc(d, 'compras', 'co-pv3'), compra({ estado: 'autorizado' })); });
  const com = await cuenta('pvC2', 'compras');
  await assertFails(updateDoc(doc(com, 'compras', 'co-pv2'), { estado: 'comprado', proveedor: 'Fantasma', proveedorId: 'pv-fantasma', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', historial: H1 }));
  await assertFails(updateDoc(doc(com, 'compras', 'co-pv3'), { estado: 'comprado', proveedor: 'Raro', proveedorId: 'cualquier-cosa', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', historial: H1 })); });
await prueba('Compra con proveedor nuevo: se crea el proveedor y se registra la compra en la misma escritura', async () => {
  await sembrar(d => setDoc(doc(d, 'compras', 'co-pv4'), compra({ estado: 'autorizado' })));
  const com = await cuenta('pvC3', 'compras');
  await assertSucceeds(lote(com, b => { b.set(doc(com, 'proveedores', 'pv-nuevo1'), { nombre: 'Almacén Nuevo', nit: '', contacto: '', telefono: '', correo: '', nota: '', por: 'Persona de prueba', porRol: 'compras', en: '2026-11-25' });
    b.update(doc(com, 'compras', 'co-pv4'), { estado: 'comprado', proveedor: 'Almacén Nuevo', proveedorId: 'pv-nuevo1', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', compradaPorCorreo: correoCuenta('pvC3'), historial: H1 }); })); });
await prueba('Compra con proveedor nuevo: si el proveedor no se crea (o se crea mal), la compra tampoco pasa', async () => {
  await sembrar(d => setDoc(doc(d, 'compras', 'co-pv5'), compra({ estado: 'autorizado' })));
  const com = await cuenta('pvC4', 'compras');
  await assertFails(lote(com, b => { b.set(doc(com, 'proveedores', 'pv-malo1'), { nombre: 'X', nit: '', contacto: '', telefono: '', correo: '', nota: '', por: 'Persona de prueba', porRol: 'compras', en: '2026-11-25' });
    b.update(doc(com, 'compras', 'co-pv5'), { estado: 'comprado', proveedor: 'X', proveedorId: 'pv-malo1', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', historial: H1 }); })); });
await prueba('Compra sin autorización con proveedor: lo pide un proveedor que existe; con uno inventado, no', async () => {
  await sembrar(d => setDoc(doc(d, 'proveedores', 'pv-sinaut'), PV('compras')));
  const com = await cuenta('pvC5', 'compras'), correo = correoCuenta('pvC5');
  await assertSucceeds(setDoc(doc(com, 'compras', 'co-pv6'), nueva(correo, { estado: 'sin-autorizar', pideRol: 'compras', proveedor: 'Ferretería El Faro', proveedorId: 'pv-sinaut', valorReal: 96000, fechaCompra: '2026-11-25', historial: H1 })));
  await assertFails(setDoc(doc(com, 'compras', 'co-pv7'), nueva(correo, { estado: 'sin-autorizar', pideRol: 'compras', proveedor: 'Ferretería El Faro', proveedorId: 'pv-inventado', valorReal: 96000, fechaCompra: '2026-11-25', historial: H1 }))); });
await prueba('Compra con proveedor: una vez recibida, nadie le cambia el proveedor (ni Bodega ni Compras)', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'proveedores', 'pv-fijo'), PV('compras')); await setDoc(doc(d, 'compras', 'co-pv8'), compra({ estado: 'comprado', proveedor: 'Ferretería El Faro', proveedorId: 'pv-fijo', valorReal: 100000, fechaCompra: '2026-11-25', historial: H2 })); });
  await assertFails(updateDoc(doc(await cuenta('pvC6', 'compras'), 'compras', 'co-pv8'), { proveedorId: 'pv-otro' }));
  await assertFails(updateDoc(doc(await cuenta('pvC7', 'asistente'), 'compras', 'co-pv8'), { estado: 'recibido', entregadoA: 'Sofía', proveedorId: 'pv-otro', historial: H3 }));
  await assertSucceeds(updateDoc(doc(await cuenta('pvC8', 'asistente'), 'compras', 'co-pv8'), { estado: 'recibido', entregadoA: 'Sofía', historial: H3 })); });

console.log('Fase 14: reservas de carro');
await limpiar();
// Cada carro tiene su conductor asignado (nombre y correo); aprobar una reserva copia ese correo.
const CC14 = correoCuenta('rsCondCar');
const VE14 = o => Object.assign({ placa: 'ABC123', marca: 'Toyota', modelo: 'Hilux', estado: 'disponible', sede: 'Bogotá', km: 1000, conductor: 'Persona', conductorCorreo: CC14, historial: H1, soat: '2027-01-01', tecno: '2027-01-01' }, o);
/** Una reserva pedida por una cuenta (su correo y su sede van dentro, como lo exigen las reglas). */
const RS = (uid, rol, o = {}) => Object.assign({ fecha: '2026-12-05', hora: '08:30', destino: 'Maicao: llevar documentos', motivo: 'Entregar los contratos firmados', estado: 'pedida', por: 'Persona ' + uid, porRol: rol, pideCorreo: correoCuenta(uid), en: '2026-11-25', sede: 'Bogotá' }, o);
const APRUEBA = (uid, o = {}) => Object.assign({ estado: 'aprobada', vehiculoId: 've-r1', placa: 'ABC123', conductor: 'Oscar Farfán', conductorCorreo: CC14, decidePor: 'Persona ' + uid, decideCorreo: correoCuenta(uid), decideEn: '2026-11-25' }, o);
const RECHAZA = (uid, o = {}) => Object.assign({ estado: 'rechazada', motivoRechazo: 'Ese día no hay carro libre', decidePor: 'Persona ' + uid, decideCorreo: correoCuenta(uid), decideEn: '2026-11-25' }, o);
const sembrarRs = (id, rol, quien, o = {}) => sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-r1'), VE14()); await setDoc(doc(d, 'reservas', id), RS(quien, rol, o)); });
await prueba('Reservas: el Conductor, Transporte y la Jefe piden un carro a su nombre (Bodega solo si la Jefe le da nivel)', async () => {
  for (const [uid, rol] of [['rsCon1', 'conductor'], ['rsTra1', 'carros'], ['rsJef1', 'jefe']]) await assertSucceeds(setDoc(doc(await cuenta(uid, rol), 'reservas', 'rs-' + uid.toLowerCase()), RS(uid, rol)));
  await assertFails(setDoc(doc(await cuenta('rsBod0', 'asistente'), 'reservas', 'rs-xrsbod0'), RS('rsBod0', 'asistente')));   // Bodega ya no tiene Vehículos
  await assertSucceeds(setDoc(doc(await cuenta('rsBod1', 'asistente', { permisos: { vehiculos: 'reporta' } }), 'reservas', 'rs-rsbod1'), RS('rsBod1', 'asistente'))); });
await prueba('Reservas: el Colaborador, el Gerente, el Financiero y Consulta (sin nivel de trabajo en Vehículos) no piden carro', async () => {
  for (const [uid, rol] of [['rsCol', 'colaborador'], ['rsGer', 'gerente'], ['rsFin', 'financiero'], ['rsCns', 'consulta']]) await assertFails(setDoc(doc(await cuenta(uid, rol), 'reservas', 'rs-x' + uid.toLowerCase()), RS(uid, rol)));
  await assertFails(setDoc(doc(await cuenta('rsCon9', 'conductor', { permisos: { vehiculos: 'ver' } }), 'reservas', 'rs-xcon9'), RS('rsCon9', 'conductor'))); });
await prueba('Reservas: nacen «pedida», con hora HH:MM, destino y motivo de largo razonable, a nombre de quien las pide y con su correo', async () => {
  const con = await cuenta('rsCon2', 'conductor');
  const mal = [['estado aprobada', { estado: 'aprobada' }], ['hora 25:00', { hora: '25:00' }], ['hora 8:30', { hora: '8:30' }], ['hora en letras', { hora: 'ocho' }], ['fecha mañana', { fecha: 'mañana' }], ['fecha con otro formato', { fecha: '05/12/2026' }],
    ['destino de 2 letras', { destino: 'ab' }], ['destino de 81 letras', { destino: 'd'.repeat(81) }], ['motivo vacío', { motivo: '' }], ['motivo de 141 letras', { motivo: 'm'.repeat(141) }], ['otro rol', { porRol: 'jefe' }],
    ['correo de otra persona', { pideCorreo: correoCuenta('otraPersona') }], ['un carro ya puesto', { vehiculoId: 've-r1' }], ['fecha de creación mala', { en: 'ayer' }]];
  for (const [i, [, o]] of mal.entries()) await assertFails(setDoc(doc(con, 'reservas', 'rs-mala' + i), RS('rsCon2', 'conductor', o)));
  await assertFails(setDoc(doc(con, 'reservas', 'RS-MAYUS'), RS('rsCon2', 'conductor')));
  await assertFails(setDoc(doc(con, 'reservas', 'xx-otro1'), RS('rsCon2', 'conductor')));
  await assertFails(setDoc(doc(con, 'reservas', 'rs-ab'), RS('rsCon2', 'conductor')));
  await assertSucceeds(setDoc(doc(con, 'reservas', 'rs-buena2'), RS('rsCon2', 'conductor', { hora: '23:59', destino: 'abc', motivo: 'xyz' }))); });
await prueba('Reservas: las ven quienes ven todos los carros (también «solo ver»); el Conductor solo las suyas; no quien no tiene Vehículos', async () => {
  await sembrarRs('rs-lee1', 'conductor', 'rsLee0');
  for (const [uid, rol] of [['rsL2', 'carros'], ['rsL4', 'jefe'], ['rsL5', 'gerente'], ['rsL6', 'consulta']]) await assertSucceeds(getDoc(doc(await cuenta(uid, rol), 'reservas', 'rs-lee1')));
  await assertFails(getDoc(doc(await cuenta('rsL1', 'conductor'), 'reservas', 'rs-lee1')));   // la pidió otra persona y no es de su carro
  await assertSucceeds(getDoc(doc(await cuenta('rsLee0', 'conductor'), 'reservas', 'rs-lee1')));   // la pidió él
  for (const [uid, rol] of [['rsN1', 'colaborador'], ['rsN2', 'logistica'], ['rsN3', 'financiero']]) await assertFails(getDoc(doc(await cuenta(uid, rol), 'reservas', 'rs-lee1')));
  await assertFails(getDoc(doc(anonimo(), 'reservas', 'rs-lee1'))); });
await prueba('Reservas: Transporte y la Jefe aprueban la reserva de otro con un carro libre y un conductor', async () => {
  for (const [i, [uid, rol]] of [['rsAp1', 'carros'], ['rsAp3', 'jefe']].entries()) {
    await sembrarRs('rs-ap' + i, 'conductor', 'rsPide');
    await assertSucceeds(updateDoc(doc(await cuenta(uid, rol), 'reservas', 'rs-ap' + i), APRUEBA(uid))); } });
await prueba('Reservas: nadie aprueba ni rechaza la suya (ni siendo Transporte, Bodega o la Jefe)', async () => {
  for (const [i, [uid, rol]] of [['rsYo1', 'carros'], ['rsYo3', 'jefe']].entries()) {
    await sembrarRs('rs-yo' + i, rol, uid);
    const db = await cuenta(uid, rol);
    await assertFails(updateDoc(doc(db, 'reservas', 'rs-yo' + i), APRUEBA(uid)));
    await assertFails(updateDoc(doc(db, 'reservas', 'rs-yo' + i), RECHAZA(uid))); } });
await prueba('Reservas: el Conductor, el Gerente, Consulta y el Colaborador no aprueban ni rechazan', async () => {
  await sembrarRs('rs-na1', 'carros', 'rsPide2');
  for (const [uid, rol] of [['rsNa1', 'conductor'], ['rsNa2', 'gerente'], ['rsNa3', 'consulta'], ['rsNa4', 'colaborador']]) { const db = await cuenta(uid, rol);
    await assertFails(updateDoc(doc(db, 'reservas', 'rs-na1'), APRUEBA(uid))); await assertFails(updateDoc(doc(db, 'reservas', 'rs-na1'), RECHAZA(uid))); } });
await prueba('Reservas: no se aprueba con un carro en el taller, con el SOAT o la técnico-mecánica vencidos ese día, que no existe o con otra placa', async () => {
  const tra = await cuenta('rsAp4', 'carros');
  const casos = [['taller', VE14({ estado: 'en-taller' }), APRUEBA('rsAp4')], ['soat vencido ese día', VE14({ soat: '2026-12-01' }), APRUEBA('rsAp4')], ['técnico vencida ese día', VE14({ tecno: '2026-12-04' }), APRUEBA('rsAp4')],
    ['otra placa', VE14(), APRUEBA('rsAp4', { placa: 'ZZZ999' })], ['carro que no existe', VE14(), APRUEBA('rsAp4', { vehiculoId: 've-no-existe' })], ['sin conductor', VE14(), APRUEBA('rsAp4', { conductor: '' })],
    ['correo de quien decide ajeno', VE14(), APRUEBA('rsAp4', { decideCorreo: correoCuenta('otra') })], ['fecha de decisión mala', VE14(), APRUEBA('rsAp4', { decideEn: 'hoy' })], ['hora de decisión con basura', VE14(), APRUEBA('rsAp4', { decideEn: '2026-11-25T20:30:00.000Z<script>' })], ['hora de decisión sin Z', VE14(), APRUEBA('rsAp4', { decideEn: '2026-11-25T20:30:00' })]];
  for (const [i, [, ve, datos]] of casos.entries()) { await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-r1'), ve); await setDoc(doc(d, 'reservas', 'rs-mal' + i), RS('rsPide3', 'conductor')); });
    await assertFails(updateDoc(doc(tra, 'reservas', 'rs-mal' + i), datos)); }
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-r1'), VE14({ soat: '2026-12-05', tecno: '2026-12-05' })); await setDoc(doc(d, 'reservas', 'rs-vig'), RS('rsPide3', 'conductor')); });
  await assertSucceeds(updateDoc(doc(tra, 'reservas', 'rs-vig'), APRUEBA('rsAp4')));
  await sembrar(async d => { await setDoc(doc(d, 'reservas', 'rs-vig2'), RS('rsPide3', 'conductor')); });
  await assertSucceeds(updateDoc(doc(tra, 'reservas', 'rs-vig2'), APRUEBA('rsAp4', { decideEn: '2026-11-25T20:30:00.000Z' }))); });
await prueba('Reservas: al aprobar no se cambia nada más (ni la fecha, ni el destino, ni quién la pidió) y no se aprueba una ya decidida', async () => {
  const tra = await cuenta('rsAp5', 'carros');
  await sembrarRs('rs-mas1', 'conductor', 'rsPide4');
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-mas1'), APRUEBA('rsAp5', { fecha: '2026-12-31' })));
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-mas1'), APRUEBA('rsAp5', { destino: 'Otro lugar' })));
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-mas1'), APRUEBA('rsAp5', { pideCorreo: correoCuenta('rsAp5') })));
  await sembrarRs('rs-mas2', 'conductor', 'rsPide4', { estado: 'rechazada', motivoRechazo: 'No hay carro' });
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-mas2'), APRUEBA('rsAp5')));
  await sembrarRs('rs-mas3', 'conductor', 'rsPide4', { estado: 'aprobada', vehiculoId: 've-r1', placa: 'ABC123', conductor: 'Oscar Farfán' });
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-mas3'), APRUEBA('rsAp5', { conductor: 'Rafael Ospino' }))); });
await prueba('Reservas: Transporte rechaza con un motivo; sin motivo o con uno de menos de 3 letras no', async () => {
  const tra = await cuenta('rsRe1', 'carros');
  await sembrarRs('rs-re1', 'conductor', 'rsPide5'); await sembrarRs('rs-re2', 'conductor', 'rsPide5'); await sembrarRs('rs-re3', 'conductor', 'rsPide5');
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-re1'), RECHAZA('rsRe1', { motivoRechazo: '' })));
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-re1'), RECHAZA('rsRe1', { motivoRechazo: 'no' })));
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-re1'), RECHAZA('rsRe1', { motivoRechazo: 'x'.repeat(141) })));
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-re1'), RECHAZA('rsRe1', { vehiculoId: 've-r1' })));
  await assertSucceeds(updateDoc(doc(tra, 'reservas', 'rs-re1'), RECHAZA('rsRe1', { decideEn: '2026-11-25T20:30:00.000Z' })));
  await assertSucceeds(updateDoc(doc(await cuenta('rsRe2', 'jefe'), 'reservas', 'rs-re2'), RECHAZA('rsRe2')));
  await assertSucceeds(updateDoc(doc(await cuenta('rsRe3', 'jefe'), 'reservas', 'rs-re3'), RECHAZA('rsRe3'))); });
await prueba('Reservas: quien pidió cancela la suya mientras está pedida; no la de otro ni una ya aprobada', async () => {
  await sembrarRs('rs-ca1', 'conductor', 'rsCa1'); await sembrarRs('rs-ca2', 'conductor', 'rsCa1'); await sembrarRs('rs-ca3', 'conductor', 'rsCa1', { estado: 'aprobada', vehiculoId: 've-r1', placa: 'ABC123', conductor: 'Oscar Farfán' });
  const dueno = await cuenta('rsCa1', 'conductor'), otro = await cuenta('rsCa2', 'conductor'), CAN = (uid, o = {}) => Object.assign({ estado: 'cancelada', canceladaPor: 'Persona ' + uid, canceladaEn: '2026-11-25' }, o);
  await assertFails(updateDoc(doc(otro, 'reservas', 'rs-ca1'), CAN('rsCa2')));
  await assertFails(updateDoc(doc(dueno, 'reservas', 'rs-ca3'), CAN('rsCa1')));
  await assertFails(updateDoc(doc(dueno, 'reservas', 'rs-ca1'), CAN('rsCa1', { canceladaEn: 'hoy' })));
  await assertFails(updateDoc(doc(dueno, 'reservas', 'rs-ca1'), CAN('rsCa1', { canceladaEn: '2026-11-25T20:30 y algo raro' })));
  await assertFails(updateDoc(doc(dueno, 'reservas', 'rs-ca1'), CAN('rsCa1', { fecha: '2027-01-01' })));
  await assertSucceeds(updateDoc(doc(dueno, 'reservas', 'rs-ca1'), CAN('rsCa1', { canceladaEn: '2026-11-25T20:30:00.000Z' })));
  await assertFails(updateDoc(doc(dueno, 'reservas', 'rs-ca1'), APRUEBA('rsCa1')));
  await assertSucceeds(updateDoc(doc(await cuenta('rsCa3', 'carros'), 'reservas', 'rs-ca3'), CAN('rsCa3')));
  await assertSucceeds(updateDoc(doc(await cuenta('rsCa4', 'jefe'), 'reservas', 'rs-ca2'), CAN('rsCa4'))); });
await prueba('Reservas: una rechazada o ya cancelada no se vuelve a mover, ni siquiera cancelándola', async () => {
  await sembrarRs('rs-fin1', 'conductor', 'rsFi1', { estado: 'rechazada', motivoRechazo: 'No hay carro' }); await sembrarRs('rs-fin2', 'conductor', 'rsFi1', { estado: 'cancelada', canceladaPor: 'Alguien', canceladaEn: '2026-11-24' });
  const jef = await cuenta('rsFi2', 'jefe'), CAN = { estado: 'cancelada', canceladaPor: 'Persona', canceladaEn: '2026-11-25' };
  await assertFails(updateDoc(doc(jef, 'reservas', 'rs-fin1'), CAN)); await assertFails(updateDoc(doc(jef, 'reservas', 'rs-fin2'), CAN)); await assertFails(updateDoc(doc(jef, 'reservas', 'rs-fin2'), APRUEBA('rsFi2'))); });
await prueba('Reservas: solo la Jefe de prueba las borra y las carga con los datos de ejemplo (la Jefe con cuenta propia no las borra)', async () => {
  await sembrarRs('rs-bo1', 'conductor', 'rsBo0'); await sembrarRs('rs-bo2', 'conductor', 'rsBo0');
  await assertFails(deleteDoc(doc(await cuenta('rsBo1', 'carros'), 'reservas', 'rs-bo1')));
  await assertFails(deleteDoc(doc(await cuenta('rsBo2', 'conductor'), 'reservas', 'rs-bo1')));
  await assertFails(deleteDoc(doc(await cuenta('rsBo3', 'jefe'), 'reservas', 'rs-bo1')));
  await assertSucceeds(deleteDoc(doc(prueba_('jefe'), 'reservas', 'rs-bo1')));
  await assertSucceeds(setDoc(doc(prueba_('jefe'), 'reservas', 'rs-ejemplo'), { fecha: '2026-11-26', hora: '07:30', destino: 'Maicao', motivo: 'Documentos', estado: 'aprobada', por: 'Oscar Farfán', porRol: 'conductor', pideCorreo: CORREOS.conductor, en: '2026-11-25', vehiculoId: 've-r1', placa: 'ABC123', conductor: 'Oscar Farfán', decidePor: 'Wilson Muñoz', decideCorreo: CORREOS.carros, decideEn: '2026-11-25' })); });
const FT14 = { frente: JPG, atras: JPG, izquierda: JPG, derecha: JPG, llantas: JPG };
const salidaConReserva = async (uid, ve, resId, entId, extra = {}) => { const db = await cuenta(uid, 'conductor');
  return lote(db, b => { b.update(doc(db, 'vehiculos', ve), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: entId });
    b.set(doc(db, 'entregas', entId), Object.assign({ vehiculoId: ve, km: 1100, tipo: 'salida', porRol: 'conductor', fotos: FT14, revision: REV_OK, conductorCorreo: correoCuenta(uid), sede: 'Bogotá' }, resId ? { reservaId: resId } : {}, extra)); }); };
await prueba('Salida de un carro con reserva: el Conductor la registra ligada a una reserva aprobada de ese mismo carro', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-r2'), VE14({ conductorCorreo: correoCuenta('rsEn1') })); await setDoc(doc(d, 'reservas', 'rs-en1'), RS('rsEn0', 'carros', { estado: 'aprobada', vehiculoId: 've-r2', placa: 'ABC123', conductor: 'Persona', conductorCorreo: correoCuenta('rsEn1') })); });
  await assertSucceeds(salidaConReserva('rsEn1', 've-r2', 'rs-en1', 'en-rs1')); });
await prueba('Salida de un carro con reserva: no se acepta una reserva que no existe, que sigue «pedida» o que es de otro carro', async () => {
  await sembrar(async d => { for (const [v, dueno] of [['ve-r3', 'rsEn2'], ['ve-r4', 'rsEn4'], ['ve-r5', 'rsEn5']]) await setDoc(doc(d, 'vehiculos', v), VE14({ conductorCorreo: correoCuenta(dueno) }));
    await setDoc(doc(d, 'reservas', 'rs-en2'), RS('rsEn0', 'carros')); await setDoc(doc(d, 'reservas', 'rs-en3'), RS('rsEn0', 'carros', { estado: 'aprobada', vehiculoId: 've-r5', placa: 'ABC123', conductor: 'Persona' })); });
  await assertFails(salidaConReserva('rsEn2', 've-r3', 'rs-no-existe', 'en-rs2'));
  await assertFails(salidaConReserva('rsEn2', 've-r3', 'rs-en2', 'en-rs3'));
  await assertFails(salidaConReserva('rsEn4', 've-r4', 'rs-en3', 'en-rs4')); });
await prueba('Salida de un carro: con un punto crítico mal (frenos, llantas, luces o dirección) o sin la revisión no sale; una llegada sí se registra', async () => {
  await sembrar(async d => { for (const [v, dueno] of [['ve-c1', 'rsCr1'], ['ve-c2', 'rsCr2'], ['ve-c3', 'rsCr3'], ['ve-c4', 'rsCr4']]) await setDoc(doc(d, 'vehiculos', v), VE14({ conductorCorreo: correoCuenta(dueno) })); });
  await assertFails(salidaConReserva('rsCr1', 've-c1', '', 'en-cr1', { revision: Object.assign({}, REV_OK, { frenos: false }) }));
  await assertFails(salidaConReserva('rsCr2', 've-c2', '', 'en-cr2', { revision: Object.assign({}, REV_OK, { direccion: false }) }));
  await assertFails(salidaConReserva('rsCr3', 've-c3', '', 'en-cr3', { revision: { frenos: true } }));
  await assertFails(salidaConReserva('rsCr4', 've-c4', '', 'en-cr4', { revision: 'todo bien' }));
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-c6'), VE14({ estado: 'en-uso', conductorCorreo: correoCuenta('rsCr5') })));
  const db = await cuenta('rsCr5', 'conductor');
  await assertSucceeds(lote(db, b => { b.update(doc(db, 'vehiculos', 've-c6'), { estado: 'disponible', km: 1100, historial: H2, ultimaEntrega: 'en-cr6' });
    b.set(doc(db, 'entregas', 'en-cr6'), { vehiculoId: 've-c6', km: 1100, tipo: 'llegada', porRol: 'conductor', fotos: FT14, revision: Object.assign({}, REV_OK, { luces: false }), conductorCorreo: correoCuenta('rsCr5'), sede: 'Bogotá' }); })); });
await prueba('Salida de un carro sin reserva (reunión o viaje suelto): sigue como antes', async () => {
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-r6'), VE14({ conductorCorreo: correoCuenta('rsEn5') })));
  await assertSucceeds(salidaConReserva('rsEn5', 've-r6', '', 'en-rs5')); });

console.log('Fase 15: cada carro tiene su conductor asignado (nombre y correo), y novedades, tanqueos y salidas llevan ese correo');
await limpiar();
const CA = o => Object.assign({ placa: 'ABC123', marca: 'Toyota', modelo: 'Hilux', estado: 'disponible', sede: 'Bogotá', km: 1000, conductor: 'Persona Uno', conductorCorreo: correoCuenta('caUno'), historial: H1, soat: '2027-01-01', tecno: '2027-01-01' }, o);
const sembrarCA = (id, o) => sembrar(d => setDoc(doc(d, 'vehiculos', id), CA(o)));
const NOV = o => Object.assign({ vehiculoId: 've-ca1', placa: 'ABC123', tipo: 'rayon', fecha: '2026-11-25T10:00:00Z', km: 1000, descripcion: 'Rayón en la puerta', foto: JPG, reporta: 'Persona', reportaRol: 'conductor', costo: 0, revisada: false, revisadaPor: '', revisadaEn: '', nota: '', conductorCorreo: correoCuenta('caUno'), sede: 'Bogotá' }, o);
const ENT = o => { const r = Object.assign({ vehiculoId: 've-ca1', km: 1100, tipo: 'salida', porRol: 'conductor', fotos: { frente: JPG, atras: JPG, izquierda: JPG, derecha: JPG, llantas: JPG }, revision: REV_OK, conductorCorreo: correoCuenta('caUno'), sede: 'Bogotá' }, o);
  if (o && 'conductorCorreo' in o && o.conductorCorreo === undefined) delete r.conductorCorreo; return r; };   // «conductorCorreo: undefined» = sin ese campo
await prueba('Carro asignado: Transporte asigna el conductor (nombre y correo juntos, con una línea de historial); la Jefe (cuenta propia) ya no', async () => {
  await sembrarCA('ve-as-caTra'); await sembrarCA('ve-as-caJef');
  await assertSucceeds(updateDoc(doc(await cuenta('caTra', 'carros'), 'vehiculos', 've-as-caTra'), { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos'), historial: H2 }));
  await assertFails(updateDoc(doc(await cuenta('caJef', 'jefe'), 'vehiculos', 've-as-caJef'), { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos'), historial: H2 })); });
await prueba('Carro asignado: el Conductor no asigna ni cambia quién tiene el carro (ni el suyo)', async () => {
  await sembrarCA('ve-as-con'); const con = await cuenta('caUno', 'conductor');
  await assertFails(updateDoc(doc(con, 'vehiculos', 've-as-con'), { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos'), historial: H2 }));
  await assertFails(updateDoc(doc(con, 'vehiculos', 've-as-con'), { conductorCorreo: '', conductor: '', historial: H2 })); });
await prueba('Carro asignado: el nombre y el correo cambian juntos; el correo es vacío o tiene forma de correo y no pasa de 120 letras', async () => {
  const tra = await cuenta('caTra2', 'carros'); await sembrarCA('ve-as-j');
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-as-j'), { conductor: 'Persona Dos', historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-as-j'), { conductorCorreo: correoCuenta('caDos'), historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-as-j'), { conductor: 'Persona Dos', conductorCorreo: 'no es un correo', historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-as-j'), { conductor: 'Persona Dos', conductorCorreo: 'a'.repeat(116) + '@x.co', historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-as-j'), { conductor: 'Persona Dos', conductorCorreo: 123, historial: H2 }));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-as-j'), { conductor: '', conductorCorreo: '', historial: H2 })); });
await prueba('Carro asignado: un conductor con un solo carro: el carro anterior queda sin conductor en el mismo lote (dos carros, un lote)', async () => {
  const tra = await cuenta('caTra3', 'carros'); await sembrarCA('ve-b1'); await sembrarCA('ve-b2', { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos') });
  await assertSucceeds(lote(tra, b => { b.update(doc(tra, 'vehiculos', 've-b1'), { conductor: '', conductorCorreo: '', historial: H2 }); b.update(doc(tra, 'vehiculos', 've-b2'), { conductor: 'Persona Uno', conductorCorreo: correoCuenta('caUno'), historial: H2 }); })); });
await prueba('Carro asignado: la Jefe de prueba actualiza los datos de ejemplo viejos (carros sin correo) con los nuevos', async () => {
  globalThis.window = globalThis.window || {};
  if (!globalThis.window.DEMO) await import('../personas.js');
  if (!globalThis.window.DatosDemo) await import('../datos-demo.js');
  const datos = globalThis.window.DatosDemo.generar(new Date());
  const viejo = JSON.parse(JSON.stringify(datos.vehiculos)); for (const v of Object.values(viejo)) { delete v.conductorCorreo; v.conductor = 'Oscar Farfán'; }
  await sembrar(async d => { for (const [id, v] of Object.entries(viejo)) await setDoc(doc(d, 'vehiculos', id), v); });
  const jefe = prueba_('jefe');
  await assertSucceeds(lote(jefe, b => { for (const [id, v] of Object.entries(datos.vehiculos)) b.set(doc(jefe, 'vehiculos', id), v); })); });
await prueba('Salida y llegada: el Conductor solo registra las de SU carro (con su correo); las de un carro de otro conductor, no', async () => {
  await sembrarCA('ve-ca1'); await sembrarCA('ve-ca2', { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos') }); await sembrarCA('ve-ca3', { estado: 'en-uso', conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos') });
  const con = await cuenta('caUno', 'conductor');
  const sale = (id, ent, extra, upd) => lote(con, b => { b.update(doc(con, 'vehiculos', id), Object.assign({ estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: ent }, upd)); b.set(doc(con, 'entregas', ent), ENT(Object.assign({ vehiculoId: id }, extra))); });
  await assertFails(sale('ve-ca2', 'en-ca2', {}));
  await assertFails(sale('ve-ca2', 'en-ca2b', { conductorCorreo: correoCuenta('caDos') }));
  await assertFails(lote(con, b => { b.update(doc(con, 'vehiculos', 've-ca3'), { estado: 'disponible', km: 1100, historial: H2, ultimaEntrega: 'en-ca3' }); b.set(doc(con, 'entregas', 'en-ca3'), ENT({ vehiculoId: 've-ca3', tipo: 'llegada', conductorCorreo: correoCuenta('caDos') })); }));
  await assertFails(sale('ve-ca1', 'en-ca1a', { conductorCorreo: correoCuenta('caDos') }));
  await assertFails(sale('ve-ca1', 'en-ca1b', { conductorCorreo: undefined }));
  await assertFails(sale('ve-ca1', 'en-ca1c', {}, { conductorCorreo: correoCuenta('caUno'), conductor: 'Otro' }));
  await assertFails(sale('ve-ca1', 'en-ca1d', {}, { conductor: 'Persona Dos' }));
  await assertSucceeds(sale('ve-ca1', 'en-ca1', {})); });
await prueba('Salida y llegada: quien tiene la función «registraSalidas» (aquí Transporte) la registra en cualquier carro, con el correo del conductor de ese carro (no con otro)', async () => {
  await sembrarCA('ve-ca4'); await sembrarCA('ve-ca5'); const tra = await cuenta('caTra4', 'carros', { funciones: { registraSalidas: true } });
  const sale = (id, ent, correo) => lote(tra, b => { b.update(doc(tra, 'vehiculos', id), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: ent }); b.set(doc(tra, 'entregas', ent), ENT({ vehiculoId: id, porRol: 'carros', conductorCorreo: correo })); });
  await assertFails(sale('ve-ca4', 'en-ca4', ''));
  await assertFails(sale('ve-ca4', 'en-ca4b', correoCuenta('caDos')));
  await assertSucceeds(sale('ve-ca4', 'en-ca4c', correoCuenta('caUno'))); });
await prueba('Novedades: llevan el correo del conductor del carro; el Conductor solo reporta en el suyo', async () => {
  await sembrarCA('ve-ca1'); await sembrarCA('ve-ca2', { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos') });
  const con = await cuenta('caUno', 'conductor'), sinCorreo = NOV(); delete sinCorreo.conductorCorreo;
  await assertSucceeds(setDoc(doc(con, 'novedades', 'no-ca1'), NOV()));
  await assertFails(setDoc(doc(con, 'novedades', 'no-ca2'), NOV({ conductorCorreo: correoCuenta('caDos') })));
  await assertFails(setDoc(doc(con, 'novedades', 'no-ca3'), sinCorreo));
  await assertFails(setDoc(doc(con, 'novedades', 'no-ca4'), NOV({ vehiculoId: 've-ca2', conductorCorreo: correoCuenta('caUno') })));
  await assertFails(setDoc(doc(con, 'novedades', 'no-ca5'), NOV({ vehiculoId: 've-ca2', conductorCorreo: correoCuenta('caDos') })));
  await assertFails(setDoc(doc(con, 'novedades', 'no-ca6'), NOV({ conductorCorreo: 99 })));
  const tra = await cuenta('caTra5', 'carros');
  await assertSucceeds(setDoc(doc(tra, 'novedades', 'no-ca7'), NOV({ vehiculoId: 've-ca2', conductorCorreo: correoCuenta('caDos'), reportaRol: 'carros' })));
  await assertFails(setDoc(doc(tra, 'novedades', 'no-ca8'), NOV({ vehiculoId: 've-ca2', conductorCorreo: correoCuenta('caUno'), reportaRol: 'carros' }))); });
await prueba('Tanqueos: llevan el correo del conductor del carro; el Conductor solo tanquea el suyo', async () => {
  const TQC = o => TQ(Object.assign({ placa: 'ABC123' }, o));   // el carro de esta prueba tiene la placa ABC123
  await sembrarCA('ve-ca1'); await sembrarCA('ve-ca2', { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos') });
  const con = await cuenta('caUno', 'conductor'), sinCorreo = TQC({ vehiculoId: 've-ca1' }); delete sinCorreo.conductorCorreo;
  await assertSucceeds(setDoc(doc(con, 'tanqueos', 'ta-ca1'), TQC({ vehiculoId: 've-ca1', conductorCorreo: correoCuenta('caUno') })));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-ca2'), TQC({ vehiculoId: 've-ca1', conductorCorreo: correoCuenta('caDos') })));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-ca3'), sinCorreo));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-ca4'), TQC({ vehiculoId: 've-ca2', conductorCorreo: correoCuenta('caDos') })));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-ca5'), TQC({ vehiculoId: 've-ca2', conductorCorreo: correoCuenta('caUno') })));
  const tra = await cuenta('caTra6', 'carros');
  await assertSucceeds(setDoc(doc(tra, 'tanqueos', 'ta-ca6'), TQC({ vehiculoId: 've-ca2', porRol: 'carros', conductorCorreo: correoCuenta('caDos') })));
  await assertFails(setDoc(doc(tra, 'tanqueos', 'ta-ca7'), TQC({ vehiculoId: 've-ca2', porRol: 'carros', conductorCorreo: correoCuenta('caUno') }))); });
await prueba('Reservas: al aprobar, el correo del conductor es el del carro escogido (no otro)', async () => {
  const tra = await cuenta('caTra7', 'carros');
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-r1'), VE14()); await setDoc(doc(d, 'reservas', 'rs-ca-a'), RS('rsPide9', 'conductor')); await setDoc(doc(d, 'reservas', 'rs-ca-b'), RS('rsPide9', 'conductor')); });
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-ca-a'), APRUEBA('caTra7', { conductorCorreo: correoCuenta('caUno') })));
  const sin = APRUEBA('caTra7'); delete sin.conductorCorreo;
  await assertFails(updateDoc(doc(tra, 'reservas', 'rs-ca-a'), sin));
  await assertSucceeds(updateDoc(doc(tra, 'reservas', 'rs-ca-b'), APRUEBA('caTra7'))); });
await prueba('Personas de prueba: Oscar (Conductor) sale en su carro; en el de otro conductor no', async () => {
  await sembrarCA('ve-os1', { conductorCorreo: CORREOS.conductor }); await sembrarCA('ve-os2', { conductor: 'Rafael Ospino', conductorCorreo: 'rafael.ospino@example.com' });
  const db = prueba_('conductor');
  const sale = (id, ent, correo) => lote(db, b => { b.update(doc(db, 'vehiculos', id), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: ent }); b.set(doc(db, 'entregas', ent), ENT({ vehiculoId: id, conductorCorreo: correo })); });
  await assertFails(sale('ve-os2', 'en-os2', 'rafael.ospino@example.com'));
  await assertSucceeds(sale('ve-os1', 'en-os1', CORREOS.conductor)); });

console.log('Fase 16: el Conductor lee solo lo de su carro (lo hace cumplir Firebase)');
await limpiar();
const { query, where } = await import('firebase/firestore');
const CORREO_UNO = correoCuenta('lcUno'), CORREO_DOS = correoCuenta('lcDos');
const sembrarLC = () => sembrar(async d => {
  await setDoc(doc(d, 'vehiculos', 've-lc1'), CA({ placa: 'AAA111', conductorCorreo: CORREO_UNO })); await setDoc(doc(d, 'vehiculos', 've-lc2'), CA({ placa: 'BBB222', conductor: 'Persona Dos', conductorCorreo: CORREO_DOS }));
  await setDoc(doc(d, 'vehiculos', 've-lc3'), CA({ placa: 'CCC333', conductor: '', conductorCorreo: '' })); await setDoc(doc(d, 'vehiculos', 've-lc4'), { placa: 'DDD444', estado: 'disponible', km: 5, historial: H1 });
  for (const [n, vid, cc] of [['1', 've-lc1', CORREO_UNO], ['2', 've-lc2', CORREO_DOS], ['3', 've-lc3', '']]) {
    await setDoc(doc(d, 'novedades', 'no-lc' + n), NOV({ vehiculoId: vid, conductorCorreo: cc })); await setDoc(doc(d, 'tanqueos', 'ta-lc' + n), TQ({ vehiculoId: vid, conductorCorreo: cc }));
    await setDoc(doc(d, 'entregas', 'en-lc' + n), ENT({ vehiculoId: vid, conductorCorreo: cc })); }
  await setDoc(doc(d, 'reservas', 'rs-lc1'), RS('lcPide', 'carros', { estado: 'aprobada', vehiculoId: 've-lc1', placa: 'AAA111', conductor: 'Persona Uno', conductorCorreo: CORREO_UNO }));
  await setDoc(doc(d, 'reservas', 'rs-lc2'), RS('lcPide', 'carros', { estado: 'aprobada', vehiculoId: 've-lc2', placa: 'BBB222', conductor: 'Persona Dos', conductorCorreo: CORREO_DOS }));
  await setDoc(doc(d, 'reservas', 'rs-lc3'), RS('lcUno', 'conductor', {})); await setDoc(doc(d, 'reservas', 'rs-lc4'), RS('lcDos', 'conductor', {})); });
const COLS_LC = [['vehiculos', 've-lc'], ['novedades', 'no-lc'], ['tanqueos', 'ta-lc'], ['entregas', 'en-lc']];
await prueba('Conductor (cuenta propia): lee su carro, sus novedades, tanqueos y salidas, y no los de otro carro ni los viejos sin correo', async () => {
  await sembrarLC(); const db = await cuenta('lcUno', 'conductor');
  for (const [col, pre] of COLS_LC) { await assertSucceeds(getDoc(doc(db, col, pre + '1'))); await assertFails(getDoc(doc(db, col, pre + '2'))); await assertFails(getDoc(doc(db, col, pre + '3'))); }
  await assertFails(getDoc(doc(db, 'vehiculos', 've-lc4'))); });
await prueba('Conductor: pide cada lista CON el filtro «conductorCorreo == mi correo» y se la dan; sin filtro, o con el correo de otro, no', async () => {
  const db = await cuenta('lcUno', 'conductor');
  for (const [col] of COLS_LC) {
    const r = await assertSucceeds(getDocs(query(collection(db, col), where('conductorCorreo', '==', CORREO_UNO))));
    if (r.size !== 1) throw new Error(col + ': esperaba 1 documento y llegaron ' + r.size);
    await assertFails(getDocs(collection(db, col)));
    await assertFails(getDocs(query(collection(db, col), where('conductorCorreo', '==', CORREO_DOS))));
    await assertFails(getDocs(query(collection(db, col), where('conductorCorreo', '==', '')))); } });
await prueba('Conductor: las reservas son las que pidió él (pideCorreo) y las de su carro (conductorCorreo); sin filtro, no', async () => {
  const db = await cuenta('lcUno', 'conductor');
  await assertSucceeds(getDoc(doc(db, 'reservas', 'rs-lc1'))); await assertSucceeds(getDoc(doc(db, 'reservas', 'rs-lc3')));
  await assertFails(getDoc(doc(db, 'reservas', 'rs-lc2'))); await assertFails(getDoc(doc(db, 'reservas', 'rs-lc4')));
  const a = await assertSucceeds(getDocs(query(collection(db, 'reservas'), where('pideCorreo', '==', CORREO_UNO)))), b = await assertSucceeds(getDocs(query(collection(db, 'reservas'), where('conductorCorreo', '==', CORREO_UNO))));
  if (a.size !== 1 || b.size !== 1) throw new Error('esperaba 1 y 1 y llegaron ' + a.size + ' y ' + b.size);
  await assertFails(getDocs(collection(db, 'reservas'))); await assertFails(getDocs(query(collection(db, 'reservas'), where('pideCorreo', '==', CORREO_DOS)))); });
await prueba('Persona de prueba (Oscar, Conductor): lo mismo, por su correo; nadie le abre los carros de otro conductor', async () => {
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-os1'), CA({ placa: 'OOO111', conductorCorreo: CORREOS.conductor })); await setDoc(doc(d, 'vehiculos', 've-os2'), CA({ placa: 'OOO222', conductor: 'Rafael Ospino', conductorCorreo: 'rafael.ospino@example.com' }));
    await setDoc(doc(d, 'tanqueos', 'ta-os1'), TQ({ vehiculoId: 've-os1', conductorCorreo: CORREOS.conductor })); await setDoc(doc(d, 'tanqueos', 'ta-os2'), TQ({ vehiculoId: 've-os2', conductorCorreo: 'rafael.ospino@example.com' })); });
  const db = prueba_('conductor');
  await assertSucceeds(getDoc(doc(db, 'vehiculos', 've-os1'))); await assertFails(getDoc(doc(db, 'vehiculos', 've-os2')));
  await assertSucceeds(getDocs(query(collection(db, 'tanqueos'), where('conductorCorreo', '==', CORREOS.conductor)))); await assertFails(getDocs(collection(db, 'tanqueos')));
  await assertFails(getDocs(query(collection(db, 'tanqueos'), where('conductorCorreo', '==', 'rafael.ospino@example.com')))); });
await prueba('Transporte (con su sede o «todasSedes»), la Jefe, el Gerente y Consulta leen los carros que les tocan', async () => {
  const tra = await cuenta('lcTra', 'carros');
  for (const [col, pre] of COLS_LC) { await assertSucceeds(getDoc(doc(tra, col, pre + '2'))); const l = await assertSucceeds(getDocs(query(collection(tra, col), where('sede', '==', 'Bogotá')))); if (l.size < 3) throw new Error('carros ' + col + ': solo llegaron ' + l.size); }
  await assertSucceeds(getDocs(query(collection(tra, 'reservas'), where('sede', '==', 'Bogotá'))));
  for (const [uid, rol] of [['lcJef', 'jefe'], ['lcGer', 'gerente'], ['lcCns', 'consulta']]) { const db = await cuenta(uid, rol);
    for (const [col, pre] of COLS_LC) { await assertSucceeds(getDoc(doc(db, col, pre + '2'))); const l = await assertSucceeds(getDocs(collection(db, col))); if (l.size < 3) throw new Error(rol + ' ' + col + ': solo llegaron ' + l.size); }
    await assertSucceeds(getDocs(collection(db, 'reservas'))); }
  for (const rol of ['carros', 'jefe', 'gerente', 'consulta']) { const db = prueba_(rol); await assertSucceeds(getDocs(collection(db, 'vehiculos'))); await assertSucceeds(getDocs(collection(db, 'tanqueos'))); await assertSucceeds(getDocs(collection(db, 'reservas'))); } });
await prueba('Un Conductor al que la Jefe le sube el nivel (a «Transporte (autoriza)» o «Solo ver») ve todos los carros que le tocan; con «Sin acceso» no ve ni el suyo', async () => {
  const s1 = await cuenta('lcSube1', 'conductor', { permisos: { vehiculos: 'autoriza' } });
  await assertSucceeds(getDocs(query(collection(s1, 'vehiculos'), where('sede', '==', 'Bogotá')))); await assertSucceeds(getDoc(doc(s1, 'vehiculos', 've-lc2')));
  const s2 = await cuenta('lcSube2', 'conductor', { permisos: { vehiculos: 'ver' } });
  await assertSucceeds(getDocs(collection(s2, 'vehiculos'))); await assertSucceeds(getDoc(doc(s2, 'vehiculos', 've-lc2')));
  const sin = await cuenta('lcUno', 'conductor', { permisos: { vehiculos: 'no' } }); await assertFails(getDoc(doc(sin, 'vehiculos', 've-lc1'))); await assertFails(getDocs(query(collection(sin, 'vehiculos'), where('conductorCorreo', '==', CORREO_UNO)))); });
await prueba('Sin Vehículos (Colaborador) o sin sesión: no se lee nada de esto', async () => {
  const col = await cuenta('lcCol', 'colaborador');
  for (const [c, pre] of COLS_LC) { await assertFails(getDoc(doc(col, c, pre + '1'))); await assertFails(getDoc(doc(anonimo(), c, pre + '1'))); }
  await assertFails(getDoc(doc(col, 'reservas', 'rs-lc1'))); });

console.log('Fase 17: compras solo de quien las puede pedir, y bodega «Hay» o «No hay» para quien solo pide material');
await limpiar();
const DISP = o => Object.assign({ nombre: 'Guantes', categoria: 'EPP', unidad: 'pares', bodega: 'Riohacha', codigo: '', hay: true }, o);
const sembrarDisp = () => sembrar(async d => { await setDoc(doc(d, 'articulos', 'ar-d1'), { nombre: 'Guantes', categoria: 'EPP', unidad: 'pares', cantidad: 5, costo: 9000, minimo: 2, maximo: 10, bodega: 'Riohacha' });
  await setDoc(doc(d, 'disponibilidad', 'ar-d1'), DISP()); });
await prueba('Quien solo pide material (cuenta propia y persona de prueba) NO lee los artículos ni la lista, pero sí «disponibilidad»', async () => {
  await sembrarDisp();
  for (const db of [await cuenta('dpPide1', 'profesional'), await cuenta('dpPide2', 'conductor'), prueba_('logistica'), prueba_('colaborador'), prueba_('profesional')]) {
    await assertFails(getDoc(doc(db, 'articulos', 'ar-d1'))); await assertFails(getDocs(collection(db, 'articulos')));
    await assertSucceeds(getDoc(doc(db, 'disponibilidad', 'ar-d1'))); await assertSucceeds(getDocs(collection(db, 'disponibilidad'))); } });
await prueba('Quien maneja inventario (Bodega, Compras, Coordinadora, Financiero, Consulta, Gerente y Jefe) sí lee los artículos y la disponibilidad', async () => {
  for (const rol of ['asistente', 'compras', 'coordcompras', 'financiero', 'consulta', 'gerente', 'jefe']) { const db = prueba_(rol); await assertSucceeds(getDoc(doc(db, 'articulos', 'ar-d1'))); await assertSucceeds(getDoc(doc(db, 'disponibilidad', 'ar-d1'))); } });
await prueba('Sin Inventario («Sin acceso») o sin sesión no se lee la disponibilidad', async () => {
  await assertFails(getDoc(doc(await cuenta('dpNo', 'asistente', { permisos: { inventario: 'no' } }), 'disponibilidad', 'ar-d1'))); await assertFails(getDoc(doc(anonimo(), 'disponibilidad', 'ar-d1'))); });
await prueba('Compras: piden Jefe, Gerente, Bodega, Compras y la Coordinadora; no quien solo pide material ni Financiero ni Consulta', async () => {
  for (const [uid, rol] of [['dpJ', 'jefe'], ['dpG', 'gerente'], ['dpB', 'asistente'], ['dpC', 'compras'], ['dpK', 'coordcompras']])
    await assertSucceeds(setDoc(doc(await cuenta(uid, rol), 'compras', 'cp-' + uid), nueva(correoCuenta(uid), { pideRol: rol, pideUid: uid })));
  for (const [uid, rol] of [['dpL', 'logistica'], ['dpP', 'profesional'], ['dpO', 'colaborador'], ['dpF', 'financiero'], ['dpN', 'consulta'], ['dpD', 'conductor'], ['dpA', 'administrativo']])
    await assertFails(setDoc(doc(await cuenta(uid, rol), 'compras', 'cp-' + uid), nueva(correoCuenta(uid), { pideRol: rol, pideUid: uid })));
  for (const rol of ['logistica', 'colaborador', 'financiero', 'conductor']) await assertFails(setDoc(doc(prueba_(rol), 'compras', 'cp-p-' + rol), nueva(rol, { pideRol: rol }))); });
await prueba('Quien solo pide material sí pide MATERIAL (solicitudes) a su nombre', async () => {
  const db = await cuenta('dpPm', 'profesional');
  await assertSucceeds(setDoc(doc(db, 'solicitudes', 'so-dp1'), { articulo: 'Guantes', cantidad: 1, pideRol: 'profesional', estado: 'pendiente', pideUid: 'dpPm', bodega: 'Riohacha' })); });
await prueba('Disponibilidad: Bodega la escribe con el artículo, y «hay» tiene que coincidir con la cantidad que queda (0 = no hay)', async () => {
  await sembrarDisp(); const b = await cuenta('dpBod', 'asistente');
  const baja = (hay, extra = {}) => lote(b, bt => { bt.update(doc(b, 'articulos', 'ar-d1'), { cantidad: 0, ultimoMov: 'mo-d1' }); bt.set(doc(b, 'movimientos', 'mo-d1'), movDe({ articuloId: 'ar-d1', tipo: 'salida', motivo: 'entrega', cantidad: 5, saldo: 0 }));
    ponerExistencia(bt, b, 'ar-d1', { cantidad: 0 });
    bt.set(doc(b, 'disponibilidad', 'ar-d1'), DISP(Object.assign({ hay }, extra))); });
  await assertFails(baja(true)); await assertFails(baja('no')); await assertFails(baja(false, { cantidad: 0 })); await assertFails(baja(false, { costo: 9000 }));
  await assertSucceeds(baja(false)); });
await prueba('Disponibilidad: al subir de 0 a más, «hay» tiene que ser verdadero; un artículo nuevo con cantidad la trae con su movimiento', async () => {
  const b = await cuenta('dpBod2', 'asistente');
  const subida = hay => lote(b, bt => {
    ponerExistencia(bt, b, 'ar-d1', { cantidad: 4 });
    bt.update(doc(b, 'articulos', 'ar-d1'), { cantidad: 4, ultimoMov: 'mo-d2' });
    bt.set(doc(b, 'movimientos', 'mo-d2'), movDe({ articuloId: 'ar-d1', tipo: 'entrada', motivo: 'compra', cantidad: 4, saldo: 4 }));
    bt.set(doc(b, 'disponibilidad', 'ar-d1'), DISP({ hay }));
  });
  await assertFails(subida(false));
  await assertSucceeds(subida(true));
  await assertSucceeds(lote(b, bt => {
    const art = { nombre: 'Casco', cantidad: 3, bodega: 'Guamal', ultimoMov: 'mo-d3' };
    ponerExistencia(bt, b, 'ar-d2', { categoria: '', unidad: '', ...art });
    bt.set(doc(b, 'articulos', 'ar-d2'), art);
    bt.set(doc(b, 'movimientos', 'mo-d3'), movDe({ articuloId: 'ar-d2', tipo: 'entrada', motivo: 'inicial', cantidad: 3, saldo: 3, bodega: 'Guamal' }));
    bt.set(doc(b, 'disponibilidad', 'ar-d2'), DISP({ nombre: 'Casco', bodega: 'Guamal', hay: true }));
  })); });
await prueba('Disponibilidad: quien solo pide (o Compras, Financiero, la Jefe con cuenta propia) no la escribe ni borra; solo la Jefe de prueba la borra con el artículo', async () => {
  await sembrarDisp();
  for (const [uid, rol] of [['dpW1', 'profesional'], ['dpW2', 'compras'], ['dpW3', 'financiero'], ['dpW4', 'colaborador'], ['dpW5', 'jefe']]) await assertFails(setDoc(doc(await cuenta(uid, rol), 'disponibilidad', 'ar-d1'), DISP()));
  const j = await cuenta('dpJef', 'jefe'), b = await cuenta('dpBod3', 'asistente'), jp = prueba_('jefe');
  await assertFails(deleteDoc(doc(b, 'disponibilidad', 'ar-d1')));
  await assertFails(lote(j, bt => { bt.delete(doc(j, 'articulos', 'ar-d1')); bt.delete(doc(j, 'disponibilidad', 'ar-d1')); }));
  // Desde F2 el artículo se borra junto con su copia sin precios (existenciasProyecto), en el mismo lote.
  await assertSucceeds(lote(jp, bt => { bt.delete(doc(jp, 'articulos', 'ar-d1')); bt.delete(doc(jp, 'disponibilidad', 'ar-d1')); bt.delete(doc(jp, 'existenciasProyecto', 'ar-d1')); })); });
await prueba('Disponibilidad: Bodega entrega un pedido con cuenta propia (pedido + artículo + movimiento + disponibilidad) y cabe en el límite de las reglas', async () => {
  const b = await cuenta('dpBod4', 'asistente');
  await sembrar(async d => { await setDoc(doc(d, 'articulos', 'ar-d9'), { nombre: 'Guantes', cantidad: 9, minimo: 1, maximo: 20, bodega: 'Riohacha' }); await setDoc(doc(d, 'disponibilidad', 'ar-d9'), DISP());
    await setDoc(doc(d, 'solicitudes', 'so-d9'), { articulo: 'Guantes', cantidad: 2, pideUid: 'x', pideRol: 'profesional', estado: 'pendiente', bodega: 'Riohacha' }); });
  await assertSucceeds(lote(b, bt => { bt.set(doc(b, 'solicitudes', 'so-d9'), { estado: 'entregada', entregadaPor: 'Bodega', fechaEntrega: '2026-11-20', motivo: '' }, { merge: true });
    ponerExistencia(bt, b, 'ar-d9', { cantidad: 7, categoria: '', unidad: '' });
    bt.update(doc(b, 'articulos', 'ar-d9'), { cantidad: 7, ultimoMov: 'mo-d9' }); bt.set(doc(b, 'movimientos', 'mo-d9'), movDe({ articuloId: 'ar-d9', tipo: 'salida', motivo: 'entrega', cantidad: 2, saldo: 7, solicitudId: 'so-d9' }));
    bt.set(doc(b, 'disponibilidad', 'ar-d9'), DISP({ hay: true })); })); });
await prueba('Disponibilidad: la Jefe de prueba carga la de todos los artículos de ejemplo, y Bodega (cuenta propia) rehace las de todos por tandas de 15', async () => {
  globalThis.window = globalThis.window || {};
  if (!globalThis.window.DEMO) await import('../personas.js');
  if (!globalThis.window.DatosDemo) await import('../datos-demo.js');
  const datos = globalThis.window.DatosDemo.generar(new Date()), jp = prueba_('jefe');
  if (!datos.disponibilidad || Object.keys(datos.disponibilidad).length !== Object.keys(datos.articulos).length) throw new Error('los datos de ejemplo no traen la disponibilidad de cada artículo');
  for (const [id, a] of Object.entries(datos.articulos)) if (datos.disponibilidad[id].hay !== (a.cantidad > 0) || 'cantidad' in datos.disponibilidad[id] || 'costo' in datos.disponibilidad[id]) throw new Error('disponibilidad mal en ' + id);
  await sembrar(async d => { for (const [id, a] of Object.entries(datos.articulos)) await setDoc(doc(d, 'articulos', id), a); });
  await assertSucceeds(lote(jp, bt => { for (const [id, v] of Object.entries(datos.disponibilidad)) bt.set(doc(jp, 'disponibilidad', id), v); }));
  const b = await cuenta('dpBod5', 'asistente');
  // Cada escritura mira su artículo (getAfter) y un lote solo puede mirar 20 documentos: «Recalcular» va por tandas de 15 artículos.
  const todas = Object.entries(datos.disponibilidad);
  await assertFails(lote(b, bt => { for (const [id, v] of todas) bt.set(doc(b, 'disponibilidad', id), v); }));
  for (let i = 0; i < todas.length; i += 15) await assertSucceeds(lote(b, bt => { for (const [id, v] of todas.slice(i, i + 15)) bt.set(doc(b, 'disponibilidad', id), v); })); });

console.log('Fase 18: funciones sueltas por persona (pideCompra, veCantidades, veTodosCarros)');
await limpiar();
const compraDe = (uid, rol) => nueva(correoCuenta(uid), { pideRol: rol, pideUid: uid });
await prueba('pideCompra: un Colaborador con la función en «sí» pide compras; sin ella o con «no», no; una Bodega con «no» ya no', async () => {
  const si = await cuenta('fnCol1', 'colaborador', { funciones: { pideCompra: true } }), sin = await cuenta('fnCol2', 'colaborador'), noC = await cuenta('fnCol3', 'colaborador', { funciones: { pideCompra: false } });
  await assertSucceeds(setDoc(doc(si, 'compras', 'cp-fn1'), compraDe('fnCol1', 'colaborador'))); await assertFails(setDoc(doc(sin, 'compras', 'cp-fn2'), compraDe('fnCol2', 'colaborador'))); await assertFails(setDoc(doc(noC, 'compras', 'cp-fn3'), compraDe('fnCol3', 'colaborador')));
  const bodNo = await cuenta('fnBod1', 'asistente', { funciones: { pideCompra: false } }), bodSi = await cuenta('fnBod2', 'asistente', { funciones: { pideCompra: true, veCantidades: true } }), coNo = await cuenta('fnCoo', 'coordcompras', { funciones: { pideCompra: false } });
  await assertFails(setDoc(doc(bodNo, 'compras', 'cp-fn4'), compraDe('fnBod1', 'asistente'))); await assertSucceeds(setDoc(doc(bodSi, 'compras', 'cp-fn5'), compraDe('fnBod2', 'asistente'))); await assertFails(setDoc(doc(coNo, 'compras', 'cp-fn6'), compraDe('fnCoo', 'coordcompras'))); });
await prueba('pideCompra: con 5 líneas y 3 cotizaciones, una cuenta propia con la función cabe en el límite de las reglas', async () => {
  const db = await cuenta('fnLim', 'profesional', { funciones: { pideCompra: true } });
  await assertSucceeds(setDoc(doc(db, 'compras', 'cp-fnl'), nueva(correoCuenta('fnLim'), { pideRol: 'profesional', pideUid: 'fnLim', valorAprox: 150, lineas: [10, 20, 30, 40, 50].map(v => linea(v)), cotizaciones: [FOTO, FOTO, FOTO] }))); });
await prueba('veCantidades: quien solo pide lee los artículos con la función en «sí»; Bodega con «no» ya no los lee', async () => {
  await sembrarDisp();
  await assertSucceeds(getDoc(doc(await cuenta('fnCan1', 'profesional', { funciones: { veCantidades: true } }), 'articulos', 'ar-d1')));
  await assertFails(getDoc(doc(await cuenta('fnCan2', 'profesional', { funciones: { veCantidades: false } }), 'articulos', 'ar-d1')));
  await assertFails(getDoc(doc(await cuenta('fnCan3', 'profesional'), 'articulos', 'ar-d1')));
  await assertFails(getDoc(doc(await cuenta('fnCan4', 'asistente', { funciones: { veCantidades: false } }), 'articulos', 'ar-d1')));
  await assertSucceeds(getDoc(doc(await cuenta('fnCan5', 'asistente'), 'articulos', 'ar-d1'))); });
await prueba('veTodosCarros: un Conductor con la función lee todos los carros de su sede; quien mira con «no» solo ve el suyo', async () => {
  await sembrarLC();
  const todos = await cuenta('lcUno', 'conductor', { funciones: { veTodosCarros: true } });
  await assertSucceeds(getDoc(doc(todos, 'vehiculos', 've-lc2'))); await assertSucceeds(getDocs(query(collection(todos, 'vehiculos'), where('sede', '==', 'Bogotá'))));
  await assertSucceeds(getDocs(query(collection(todos, 'tanqueos'), where('sede', '==', 'Bogotá')))); await assertSucceeds(getDocs(query(collection(todos, 'reservas'), where('sede', '==', 'Bogotá'))));
  const ver = await cuenta('lcDos', 'consulta', { funciones: { veTodosCarros: false } });
  await assertFails(getDoc(doc(ver, 'vehiculos', 've-lc1'))); await assertSucceeds(getDoc(doc(ver, 'vehiculos', 've-lc2'))); await assertFails(getDocs(collection(ver, 'vehiculos')));
  await assertSucceeds(getDocs(query(collection(ver, 'novedades'), where('conductorCorreo', '==', CORREO_DOS))));
  const sin = await cuenta('lcUno', 'conductor'); await assertFails(getDoc(doc(sin, 'vehiculos', 've-lc2'))); });
await prueba('veTodosCarros: con la función, el Conductor igual solo registra salidas en SU carro', async () => {
  await sembrarCA('ve-fn2', { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos') });
  const con = await cuenta('caUno', 'conductor', { funciones: { veTodosCarros: true } });
  await assertFails(lote(con, b => { b.update(doc(con, 'vehiculos', 've-fn2'), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: 'en-fn2' }); b.set(doc(con, 'entregas', 'en-fn2'), ENT({ vehiculoId: 've-fn2', conductorCorreo: correoCuenta('caDos') })); })); });
await prueba('Funciones: el Administrador las da a otra persona (solo las válidas, verdadero o falso); no una clave inventada, ni a sí mismo, ni a Dirección; la Jefe ya no', async () => {
  const a = await cuenta('fnAdm', 'admin'), j = await cuenta('fnJef', 'jefe'); await cuenta('fnObj', 'colaborador'); await cuenta('fnGer', 'gerente');
  await assertSucceeds(updateDoc(doc(a, 'usuarios', 'fnObj'), { funciones: { pideCompra: true, veCantidades: false, veTodosCarros: true } }));
  await assertSucceeds(updateDoc(doc(a, 'usuarios', 'fnObj'), { funciones: {} }));
  for (const mal of [{ puedeTodo: true }, { pideCompra: 'si' }, { veCantidades: 1 }, { veTodosCarros: null }, 'todas', ['pideCompra']]) await assertFails(updateDoc(doc(a, 'usuarios', 'fnObj'), { funciones: mal }));
  await assertFails(updateDoc(doc(a, 'usuarios', 'fnAdm'), { funciones: { pideCompra: true } })); await assertFails(updateDoc(doc(a, 'usuarios', 'fnGer'), { funciones: { pideCompra: false } }));
  await assertFails(updateDoc(doc(j, 'usuarios', 'fnObj'), { funciones: { pideCompra: true } }));
  const con = await cuenta('fnCon', 'conductor'); await assertFails(updateDoc(doc(con, 'usuarios', 'fnCon'), { funciones: { veTodosCarros: true } }));
  const bod = await cuenta('fnBod9', 'asistente'); await assertFails(updateDoc(doc(bod, 'usuarios', 'fnObj'), { funciones: { pideCompra: true } })); await assertFails(updateDoc(doc(prueba_('admin'), 'usuarios', 'fnObj'), { funciones: { pideCompra: true } })); });
await prueba('Funciones: un perfil nuevo no puede nacer con funciones puestas por la persona', async () => {
  await sembrar(db => setDoc(doc(db, 'codigos', 'COL-FNFN-AAAA'), { rol: 'colaborador', activo: true, por: 'Admin', en: '2026-11-20' }));
  const db = nuevoCtx('fnNuevo', 'fnnuevo@correo-inventado.test');
  await assertFails(setDoc(doc(db, 'usuarios', 'fnNuevo'), { nombre: 'Nuevo Fn', correo: 'fnnuevo@correo-inventado.test', rol: 'colaborador', codigo: 'COL-FNFN-AAAA', activo: true, en: '2026-11-20', funciones: { pideCompra: true } })); });
await prueba('Funciones: las plantillas de rol también las llevan (solo las válidas, sí o no)', async () => {
  const a = await cuenta('fnAdmP', 'admin'), pl = (o = {}) => Object.assign({ nombre: 'Plantilla con funciones', rolBase: 'colaborador', permisos: {}, extras: [], funciones: { pideCompra: true }, descripcion: '', activa: true, por: 'Admin', uid: 'fnAdmP', en: '2026-11-20', version: 1 }, o);
  await assertSucceeds(setDoc(doc(a, 'plantillasRol', 'pl-fn1'), pl())); await assertFails(setDoc(doc(a, 'plantillasRol', 'pl-fn2'), pl({ funciones: { otra: true } }))); await assertFails(setDoc(doc(a, 'plantillasRol', 'pl-fn3'), pl({ funciones: { pideCompra: 'x' } }))); });
await prueba('Funciones: aplicar una plantilla con funciones a 200 personas en un solo lote cabe en las reglas', async () => {
  const a = await cuenta('fnAdmL', 'admin');
  await sembrar(async d => { for (let i = 0; i < 200; i++) await setDoc(doc(d, 'usuarios', 'fnp' + i), { nombre: 'Persona ' + i, correo: 'fnp' + i + '@correo-inventado.test', rol: 'colaborador', codigo: 'X', activo: true, en: '2026-11-20' }); });
  await assertSucceeds(lote(a, b => { for (let i = 0; i < 200; i++) { b.update(doc(a, 'usuarios', 'fnp' + i), { rol: 'colaborador', permisos: {}, extras: [], funciones: { pideCompra: true }, plantillaId: 'pl-fn1' });
    b.set(doc(a, 'auditoriaPermisos', 'au-fn' + i), { quien: 'fnAdmL', quienCorreo: correoCuenta('fnAdmL'), aQuien: 'fnp' + i, antes: {}, despues: { funciones: { pideCompra: true } }, plantillaId: 'pl-fn1', accion: 'aplicar-plantilla', en: '2026-11-20T10:00:00Z' }); } })); });

console.log('Paso 13: plantillas de rol y auditoría de permisos');
const PL = (o = {}) => Object.assign({ nombre: 'Almacenista Guamal', rolBase: 'asistente', permisos: { vehiculos: 'ver', reuniones: 'no' }, extras: ['compra'], descripcion: 'Bodega con vehículos en solo ver',
  activa: true, por: 'Persona Admin', uid: 'admPl', en: '2026-12-03T10:00:00Z', version: 1 }, o);
const AU = (o = {}) => Object.assign({ quien: 'admPl', quienCorreo: 'admPl@correo-inventado.test', aQuien: 'bodPl1', antes: { rol: 'asistente', permisos: {}, extras: [] },
  despues: { rol: 'asistente', permisos: { vehiculos: 'ver' }, extras: ['compra'] }, plantillaId: 'pl-1', accion: 'aplicar-plantilla', en: '2026-12-03T10:00:00Z' }, o);
await limpiar();
const admPl = await cuenta('admPl', 'admin');
await prueba('el Administrador (cuenta propia) crea una plantilla válida, la lee y la edita', async () => {
  await assertSucceeds(setDoc(doc(admPl, 'plantillasRol', 'pl-1'), PL()));
  await assertSucceeds(getDoc(doc(admPl, 'plantillasRol', 'pl-1')));
  await assertSucceeds(setDoc(doc(admPl, 'plantillasRol', 'pl-1'), PL({ version: 2, descripcion: 'Otra' }))); });
await prueba('las personas de prueba (Administrador y Jefe, clave pública) no crean ni leen plantillas', async () => {
  await assertFails(setDoc(doc(prueba_('admin'), 'plantillasRol', 'pl-2'), PL({ uid: 'uid-admin' })));
  await assertFails(getDoc(doc(prueba_('admin'), 'plantillasRol', 'pl-1')));
  await assertFails(setDoc(doc(prueba_('jefe'), 'plantillasRol', 'pl-2'), PL({ uid: 'uid-jefe' })));
  await assertFails(getDoc(doc(prueba_('jefe'), 'plantillasRol', 'pl-1'))); });
await prueba('otros roles (Jefe, Gerente, Bodega, Soporte) no crean, no leen y no borran plantillas', async () => {
  for (const [uid, rol] of [['jefPlNo', 'jefe'], ['gerPl', 'gerente'], ['bodPl', 'asistente'], ['sopPl', 'soporte']]) {
    const db = await cuenta(uid, rol);
    await assertFails(setDoc(doc(db, 'plantillasRol', 'pl-x'), PL({ uid })));
    await assertFails(getDoc(doc(db, 'plantillasRol', 'pl-1')));
    await assertFails(deleteDoc(doc(db, 'plantillasRol', 'pl-1'))); } });
await prueba('una plantilla nunca es de Dirección (Administrador, Jefe ni Gerente), ni de un rol que no existe', async () => {
  for (const rolBase of ['admin', 'jefe', 'gerente', 'inventado', '']) await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ rolBase }))); });
await prueba('una plantilla no acepta niveles inválidos, módulos inventados ni permisos extra que no existen', async () => {
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ permisos: { equipos: 'jefe' } })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ permisos: { inventario: 'gerente' } })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ permisos: { otro: 'ver' } })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ permisos: { reuniones: 'actas' } })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ extras: ['general'] })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ extras: 'compra' }))); });
await prueba('una plantilla no acepta nombre corto o largo, campos de más, otro uid, versión 0 ni activa que no es verdadero o falso', async () => {
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ nombre: 'ab' })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ nombre: 'x'.repeat(61) })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ esJefe: true })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ uid: 'otraPersona' })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ version: 0 })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ activa: 'si' })));
  await assertFails(setDoc(doc(admPl, 'plantillasRol', 'pl-m'), PL({ descripcion: 'x'.repeat(161) }))); });
await prueba('el Administrador borra una plantilla', async () => { await assertSucceeds(setDoc(doc(admPl, 'plantillasRol', 'pl-b'), PL())); await assertSucceeds(deleteDoc(doc(admPl, 'plantillasRol', 'pl-b'))); });

await prueba('aplicar una plantilla: el Administrador cambia rol, permisos, extras y plantillaId de una persona y deja la auditoría en el mismo lote', async () => {
  await cuenta('bodPl1', 'asistente');
  await assertSucceeds(lote(admPl, b => { b.update(doc(admPl, 'usuarios', 'bodPl1'), { rol: 'asistente', permisos: { vehiculos: 'ver', reuniones: 'no' }, extras: ['compra'], plantillaId: 'pl-1' });
    b.set(doc(admPl, 'auditoriaPermisos', 'au-1'), AU()); })); });
await prueba('al cambiar a mano lo de una persona se puede quitar la marca de plantilla (plantillaId vacío)', async () => {
  await assertSucceeds(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { permisos: { vehiculos: 'reporta' }, plantillaId: '' })); });
await prueba('aplicar una plantilla no sirve para ascender a Dirección ni para tocar a quien ya lo es ni a sí mismo', async () => {
  await cuenta('gerPl2', 'gerente'); await cuenta('jefPl2', 'jefe'); await cuenta('admPl2', 'admin');
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { rol: 'jefe', plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { rol: 'gerente', plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { rol: 'admin', plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'gerPl2'), { rol: 'asistente', plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'jefPl2'), { rol: 'asistente', plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'admPl2'), { rol: 'asistente', plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'admPl'), { plantillaId: 'pl-1' })); });
await prueba('plantillaId debe ser texto de hasta 40 letras, y nadie más que el Administrador lo cambia', async () => {
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { plantillaId: 'x'.repeat(41) }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { plantillaId: 7 }));
  await assertFails(updateDoc(doc(admPl, 'usuarios', 'bodPl1'), { plantillaId: ['a'] }));
  await assertFails(updateDoc(doc(await cuenta('bodPl1', 'asistente'), 'usuarios', 'bodPl1'), { plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(await cuenta('gerPl', 'gerente'), 'usuarios', 'bodPl1'), { plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(await cuenta('jefPlNo', 'jefe'), 'usuarios', 'bodPl1'), { plantillaId: 'pl-1' })); });
await prueba('las personas de prueba (Administrador y Jefe) no pueden cambiar el perfil de una cuenta con una plantilla', async () => {
  await assertFails(updateDoc(doc(prueba_('admin'), 'usuarios', 'bodPl1'), { plantillaId: 'pl-1' }));
  await assertFails(updateDoc(doc(prueba_('jefe'), 'usuarios', 'bodPl1'), { plantillaId: 'pl-1' })); });

await prueba('auditoría: el Administrador la crea con su propia cuenta y la lee; nadie más la lee ni la crea', async () => {
  await assertSucceeds(setDoc(doc(admPl, 'auditoriaPermisos', 'au-2'), AU()));
  await assertSucceeds(getDoc(doc(admPl, 'auditoriaPermisos', 'au-2')));
  await assertFails(getDoc(doc(await cuenta('jefPlNo', 'jefe'), 'auditoriaPermisos', 'au-2')));
  await assertFails(getDoc(doc(await cuenta('gerPl', 'gerente'), 'auditoriaPermisos', 'au-2')));
  await assertFails(getDoc(doc(prueba_('admin'), 'auditoriaPermisos', 'au-2')));
  await assertFails(setDoc(doc(prueba_('admin'), 'auditoriaPermisos', 'au-3'), AU({ quien: 'uid-admin' })));
  await assertFails(setDoc(doc(await cuenta('bodPl', 'asistente'), 'auditoriaPermisos', 'au-3'), AU({ quien: 'bodPl' }))); });
await prueba('auditoría: no se crea a nombre de otra persona, ni sobre sí mismo, ni con campos inválidos', async () => {
  await assertFails(setDoc(doc(admPl, 'auditoriaPermisos', 'au-4'), AU({ quien: 'otraPersona' })));
  await assertFails(setDoc(doc(admPl, 'auditoriaPermisos', 'au-4'), AU({ aQuien: 'admPl' })));
  await assertFails(setDoc(doc(admPl, 'auditoriaPermisos', 'au-4'), AU({ accion: 'borrar-todo' })));
  await assertFails(setDoc(doc(admPl, 'auditoriaPermisos', 'au-4'), AU({ extra: 1 })));
  await assertFails(setDoc(doc(admPl, 'auditoriaPermisos', 'au-4'), AU({ antes: 'texto' }))); });
await prueba('auditoría: nunca se cambia ni se borra (ni el Administrador)', async () => {
  await assertFails(updateDoc(doc(admPl, 'auditoriaPermisos', 'au-2'), { accion: 'cambio-manual' }));
  await assertFails(setDoc(doc(admPl, 'auditoriaPermisos', 'au-2'), AU({ accion: 'cambio-manual' })));
  await assertFails(deleteDoc(doc(admPl, 'auditoriaPermisos', 'au-2'))); });
// Cuántas personas caben en un lote (cada persona: su perfil + su línea de auditoría). Las reglas de «usuarios» y de «auditoriaPermisos» no leen otros documentos.
await prueba('aplicar una plantilla a 200 personas en un solo lote (400 escrituras) cabe en las reglas', async () => {
  await sembrar(async d => { for (let i = 0; i < 200; i++) await setDoc(doc(d, 'usuarios', 'masa' + i), { nombre: 'Persona masa ' + i, correo: 'masa' + i + '@correo-inventado.test', rol: 'colaborador', codigo: 'X', activo: true, en: '2026-11-20' }); });
  await assertSucceeds(lote(admPl, b => { for (let i = 0; i < 200; i++) {
    b.update(doc(admPl, 'usuarios', 'masa' + i), { rol: 'asistente', permisos: { vehiculos: 'ver' }, extras: ['compra'], plantillaId: 'pl-1' });
    b.set(doc(admPl, 'auditoriaPermisos', 'au-masa' + i), AU({ aQuien: 'masa' + i })); } })); });

console.log('Matriz, fase 2: Bodega fuera de Vehículos; Colaborador y Financiero fuera de Reuniones (pruebas de ataque)');
await limpiar();
await sembrar(async d => {
  await setDoc(doc(d, 'vehiculos', 've-m2'), CA({})); await setDoc(doc(d, 'reservas', 'rs-m2'), RS('m2Pide', 'conductor'));
  await setDoc(doc(d, 'novedades', 'no-m2'), NOV({ vehiculoId: 've-m2' })); await setDoc(doc(d, 'entregas', 'en-m2'), ENT({ vehiculoId: 've-m2' }));
  await setDoc(doc(d, 'tanqueos', 'ta-m2'), { vehiculoId: 've-m2', placa: 'ABC123', fecha: '2026-11-25T10:00:00Z', km: 1000, galones: 10, valor: 100000, lleno: true, foto: JPG, por: 'P', porRol: 'conductor', conductorCorreo: correoCuenta('caUno'), sede: 'Bogotá' });
  await setDoc(doc(d, 'reuniones', 're-m2'), { comunidad: 'X', fecha: '2026-12-05', estado: 'programada', historial: [] });
  await setDoc(doc(d, 'necesidades', 'ne-m2a'), { reunionId: 're-m2', tipo: 'carros', responsableRol: 'jefe', estado: 'pendiente', informes: [] });
  await setDoc(doc(d, 'necesidades', 'ne-m2b'), { reunionId: 're-m2', tipo: 'refrigerios', responsableRol: 'jefe', estado: 'pendiente', informes: [] }); });
const INFORME = o => ({ informes: [Object.assign({ rol: 'asistente', texto: 'Hay 3 camionetas', por: 'Persona', fecha: '2026-11-25T10:00:00Z' }, o)] });
await prueba('Andrés (Bodega de prueba) no lee Vehículos, novedades, tanqueos, salidas ni reservas', async () => {
  const db = prueba_('asistente');
  for (const [col, id] of [['vehiculos', 've-m2'], ['novedades', 'no-m2'], ['tanqueos', 'ta-m2'], ['entregas', 'en-m2'], ['reservas', 'rs-m2']]) await assertFails(getDoc(doc(db, col, id)));
  await assertFails(getDocs(collection(db, 'vehiculos'))); });
await prueba('Andrés no aprueba ni rechaza una reserva de carro', async () => {
  const db = prueba_('asistente');
  await assertFails(updateDoc(doc(db, 'reservas', 'rs-m2'), APRUEBA('asistente', { vehiculoId: 've-m2', decideCorreo: CORREOS.asistente })));
  await assertFails(updateDoc(doc(db, 'reservas', 'rs-m2'), RECHAZA('asistente', { decideCorreo: CORREOS.asistente }))); });
await prueba('Andrés no pide un carro, no asigna conductor, no cambia documentos ni manda un carro al taller', async () => {
  const db = prueba_('asistente');
  await assertFails(setDoc(doc(db, 'reservas', 'rs-m2x'), RS('asistente', 'asistente', { pideCorreo: CORREOS.asistente })));
  await assertFails(updateDoc(doc(db, 'vehiculos', 've-m2'), { conductor: 'Otra', conductorCorreo: correoCuenta('caDos'), historial: H2 }));
  await assertFails(updateDoc(doc(db, 'vehiculos', 've-m2'), { soat: '2027-06-30', historial: H2 }));
  await assertFails(updateDoc(doc(db, 'vehiculos', 've-m2'), { estado: 'en-taller', historial: H2 })); });
await prueba('Andrés no crea una salida ni una llegada, ni una novedad, ni un tanqueo', async () => {
  const db = prueba_('asistente');
  await assertFails(lote(db, b => { b.update(doc(db, 'vehiculos', 've-m2'), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: 'en-m2x' });
    b.set(doc(db, 'entregas', 'en-m2x'), ENT({ vehiculoId: 've-m2', porRol: 'asistente' })); }));
  await assertFails(setDoc(doc(db, 'novedades', 'no-m2x'), NOV({ vehiculoId: 've-m2', reportaRol: 'asistente' })));
  await assertFails(setDoc(doc(db, 'tanqueos', 'ta-m2x'), { vehiculoId: 've-m2', placa: 'ABC123', fecha: '2026-11-25T10:00:00Z', km: 1100, galones: 10, valor: 100000, lleno: true, foto: JPG, por: 'P', porRol: 'asistente', conductorCorreo: correoCuenta('caUno'), sede: 'Bogotá' })); });
await prueba('Andrés no revisa una novedad de un carro', () => assertFails(updateDoc(doc(prueba_('asistente'), 'novedades', 'no-m2'), { costo: 1000, nota: 'ok', revisada: true, revisadaPor: 'Andrés', revisadaEn: '2026-11-26' })));
await prueba('Andrés no informa qué carros hay en una reunión (es de Transporte); la comida sí la sigue informando Bodega', async () => {
  await assertFails(updateDoc(doc(prueba_('asistente'), 'necesidades', 'ne-m2a'), INFORME()));
  await assertSucceeds(updateDoc(doc(prueba_('carros'), 'necesidades', 'ne-m2a'), INFORME({ rol: 'carros' })));
  await assertSucceeds(updateDoc(doc(prueba_('asistente'), 'necesidades', 'ne-m2b'), INFORME({ texto: 'Hay 12 refrigerios' }))); });
await prueba('Bodega con cuenta propia a la que la Jefe le puso «Vehículos: Transporte (autoriza)» sí aprueba una reserva (el nivel que da la Jefe sí vale)', async () => {
  const db = await cuenta('m2Bod', 'asistente', { permisos: { vehiculos: 'autoriza' } });
  await assertSucceeds(updateDoc(doc(db, 'reservas', 'rs-m2'), APRUEBA('m2Bod', { vehiculoId: 've-m2', conductorCorreo: correoCuenta('caUno') }))); });
await prueba('Transporte (de prueba) sí aprueba una reserva de otro con un carro libre y un conductor', async () => {
  await sembrar(db => setDoc(doc(db, 'reservas', 'rs-m2t'), RS('m2Pide', 'conductor')));
  await assertSucceeds(updateDoc(doc(prueba_('carros'), 'reservas', 'rs-m2t'), APRUEBA('carros', { vehiculoId: 've-m2', conductorCorreo: correoCuenta('caUno'), decideCorreo: CORREOS.carros }))); });
await prueba('Colaborador y Financiero (de prueba) ya no leen Reuniones; con «Reuniones: Solo ver» que les dé la Jefe, sí', async () => {
  for (const rol of ['colaborador', 'financiero']) { await assertFails(getDoc(doc(prueba_(rol), 'reuniones', 're-m2'))); await assertFails(getDoc(doc(prueba_(rol), 'necesidades', 'ne-m2b'))); }
  const col = await cuenta('m2Col', 'colaborador', { permisos: { reuniones: 'ver' } });
  await assertSucceeds(getDoc(doc(col, 'reuniones', 're-m2'))); await assertFails(updateDoc(doc(col, 'necesidades', 'ne-m2b'), INFORME({ rol: 'colaborador' }))); });

console.log('Matriz, fase 3: aprobar no es ejecutar (Transporte aprueba y no registra salidas ni llegadas; las registra el Conductor de ese carro, la Jefe o quien tenga la función «registraSalidas»)');
await limpiar();
const SALE = (db, vId, entId, o = {}) => lote(db, b => { b.update(doc(db, 'vehiculos', vId), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: entId });
  b.set(doc(db, 'entregas', entId), ENT(Object.assign({ vehiculoId: vId }, o))); });
const LLEGA = (db, vId, entId, o = {}) => lote(db, b => { b.update(doc(db, 'vehiculos', vId), { estado: 'disponible', km: 1200, historial: H3, ultimaEntrega: entId });
  b.set(doc(db, 'entregas', entId), ENT(Object.assign({ vehiculoId: vId, tipo: 'llegada', km: 1200 }, o))); });
await prueba('Transporte (cuenta propia y de prueba) no crea una salida ni una llegada de un carro', async () => {
  const tra = await cuenta('f3Tra', 'carros');
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-f3a'), CA({})); await setDoc(doc(d, 'vehiculos', 've-f3b'), CA({ estado: 'en-uso' })); await setDoc(doc(d, 'vehiculos', 've-f3c'), CA({})); });
  await assertFails(SALE(tra, 've-f3a', 'en-f3a', { porRol: 'carros' }));
  await assertFails(LLEGA(tra, 've-f3b', 'en-f3b', { porRol: 'carros' }));
  await assertFails(SALE(prueba_('carros'), 've-f3c', 'en-f3c', { porRol: 'carros', conductorCorreo: correoCuenta('caUno') })); });
await prueba('Transporte no pasa un carro a «en uso» ni lo saca de «en uso» sin una entrega, ni con una entrega suelta', async () => {
  const tra = await cuenta('f3Tra2', 'carros');
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-f3d'), CA({})); await setDoc(doc(d, 'vehiculos', 've-f3e'), CA({ estado: 'en-uso' })); });
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-f3d'), { estado: 'en-uso', historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-f3e'), { estado: 'disponible', historial: H2 }));
  await assertFails(updateDoc(doc(tra, 'vehiculos', 've-f3d'), { ultimaEntrega: 'en-x', historial: H2 })); });
await prueba('Transporte sí manda un carro al taller y lo saca, y sí cambia documentos y asigna conductor aunque el carro esté en uso', async () => {
  const tra = await cuenta('f3Tra3', 'carros');
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-f3f'), CA({})); await setDoc(doc(d, 'vehiculos', 've-f3g'), CA({ estado: 'en-uso' })); });
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-f3f'), { estado: 'en-taller', historial: H2 }));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-f3f'), { estado: 'disponible', historial: H3 }));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-f3g'), { soat: '2027-06-30', historial: H2 }));
  await assertSucceeds(updateDoc(doc(tra, 'vehiculos', 've-f3g'), { conductor: 'Persona Dos', conductorCorreo: correoCuenta('caDos'), historial: H3 })); });
await prueba('el Conductor registra la salida y la llegada de SU carro (con su entrega); la de otro carro no', async () => {
  const con = await cuenta('caUno', 'conductor');
  await sembrar(async d => { await setDoc(doc(d, 'vehiculos', 've-f3h'), CA({})); await setDoc(doc(d, 'vehiculos', 've-f3i'), CA({ conductorCorreo: correoCuenta('caDos'), conductor: 'Persona Dos' })); });
  await assertFails(SALE(con, 've-f3i', 'en-f3i', { conductorCorreo: correoCuenta('caDos') }));
  await assertSucceeds(SALE(con, 've-f3h', 'en-f3h'));
  await assertSucceeds(LLEGA(con, 've-f3h', 'en-f3h2')); });
await prueba('la Jefe (cuenta propia) ya no registra la salida de un carro', async () => {
  await sembrar(d => setDoc(doc(d, 'vehiculos', 've-f3j'), CA({})));
  await assertFails(SALE(await cuenta('f3Jef', 'jefe'), 've-f3j', 'en-f3j', { porRol: 'jefe' })); });
await prueba('«registraSalidas»: Transporte con esa función (que da el Administrador) registra la salida y la llegada de cualquier carro; sin ella no; el Conductor con ella saca un carro ajeno', async () => {
  const sin = await cuenta('f3TraSin', 'carros'), con = await cuenta('f3TraCon', 'carros', { funciones: { registraSalidas: true } }), no = await cuenta('f3TraNo', 'carros', { funciones: { registraSalidas: false } });
  const cond = await cuenta('f3Cond', 'conductor'), condFn = await cuenta('f3CondFn', 'conductor', { funciones: { registraSalidas: true } });
  await sembrar(async d => { for (const id of ['k', 'l', 'm', 'n', 'o']) await setDoc(doc(d, 'vehiculos', 've-f3' + id), CA({})); });
  await assertFails(SALE(sin, 've-f3k', 'en-f3k', { porRol: 'carros' }));
  await assertFails(SALE(no, 've-f3k', 'en-f3k', { porRol: 'carros' }));
  await assertSucceeds(SALE(con, 've-f3k', 'en-f3k', { porRol: 'carros' }));
  await assertSucceeds(LLEGA(con, 've-f3k', 'en-f3k2', { porRol: 'carros' }));
  await assertFails(SALE(cond, 've-f3l', 'en-f3l', { porRol: 'conductor' }));
  await assertSucceeds(SALE(condFn, 've-f3l', 'en-f3l', { porRol: 'conductor' })); });
await prueba('«registraSalidas» no la tiene quien no trabaja en Vehículos: Consulta, Gerente (solo ver) y Colaborador no sacan un carro aunque se la den', async () => {
  await sembrar(async d => { for (const id of ['p', 'q', 'r']) await setDoc(doc(d, 'vehiculos', 've-f3' + id), CA({})); });
  for (const [uid, rol, id] of [['f3Cns', 'consulta', 'p'], ['f3Ger', 'gerente', 'q'], ['f3Col', 'colaborador', 'r']]) await assertFails(SALE(await cuenta(uid, rol, { funciones: { registraSalidas: true } }), 've-f3' + id, 'en-f3' + id, { porRol: rol })); });
await prueba('solo el Administrador da la función «registraSalidas» (y la plantilla de rol también la puede llevar); ni la Jefe ni Bodega se la dan a nadie', async () => {
  await cuenta('f3Obj', 'carros'); const adm = await cuenta('f3Adm2', 'admin');
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'f3Obj'), { funciones: { registraSalidas: true } }));
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'f3Obj'), { funciones: { registraSalidas: false, pideCompra: true } }));
  await assertFails(updateDoc(doc(adm, 'usuarios', 'f3Obj'), { funciones: { registraSalidas: 'si' } }));
  await assertFails(updateDoc(doc(await cuenta('f3JefNo', 'jefe'), 'usuarios', 'f3Obj'), { funciones: { registraSalidas: true } }));
  await assertFails(updateDoc(doc(await cuenta('f3Bod', 'asistente'), 'usuarios', 'f3Obj'), { funciones: { registraSalidas: true } })); });

console.log('Matriz, fase 4: quien solo pide material lee solo lo suyo, también las personas de prueba (y el Gerente sí pide material)');
await limpiar();
const SO = (o = {}) => Object.assign({ articulo: 'Guantes', cantidad: 1, pide: 'Persona', pideRol: 'conductor', estado: 'pendiente', bodega: 'Riohacha', pideCorreo: CORREOS.conductor }, o);
await sembrar(async d => {
  await setDoc(doc(d, 'compras', 'co-f4a'), compra({ pideCorreo: CORREOS.conductor, pideRol: 'conductor' })); await setDoc(doc(d, 'compras', 'co-f4b'), compra({ pideCorreo: CORREOS.profesional, pideRol: 'profesional' }));
  await setDoc(doc(d, 'solicitudes', 'so-f4a'), SO()); await setDoc(doc(d, 'solicitudes', 'so-f4b'), SO({ pideCorreo: CORREOS.profesional, pideRol: 'profesional' })); });
await prueba('el Conductor (de prueba) no lista todas las compras ni todos los pedidos de material: sin filtro Firebase lo niega', async () => {
  const db = prueba_('conductor');
  await assertFails(getDocs(collection(db, 'compras'))); await assertFails(getDocs(collection(db, 'solicitudes'))); });
await prueba('el Conductor (de prueba) no lee la compra ni el pedido de otra persona, y sí los suyos (con el filtro por su correo)', async () => {
  const db = prueba_('conductor');
  await assertFails(getDoc(doc(db, 'compras', 'co-f4b'))); await assertFails(getDoc(doc(db, 'solicitudes', 'so-f4b')));
  await assertSucceeds(getDoc(doc(db, 'compras', 'co-f4a'))); await assertSucceeds(getDoc(doc(db, 'solicitudes', 'so-f4a')));
  const q = col => getDocs(query(collection(db, col), where('pideCorreo', '==', CORREOS.conductor)));
  const c = await assertSucceeds(q('compras')), so = await assertSucceeds(q('solicitudes'));
  if (c.size !== 1 || so.size !== 1) throw new Error(`llegaron ${c.size} compras y ${so.size} pedidos`);
  await assertFails(getDocs(query(collection(db, 'solicitudes'), where('pideCorreo', '==', CORREOS.profesional)))); });
await prueba('quien maneja inventario (Bodega, Jefe, Gerente, Coordinadora) de prueba sigue leyendo todo', async () => {
  for (const rol of ['asistente', 'jefe', 'gerente', 'coordcompras', 'compras']) { const db = prueba_(rol); await assertSucceeds(getDocs(collection(db, 'compras'))); await assertSucceeds(getDocs(collection(db, 'solicitudes'))); } });
await prueba('un pedido de material nuevo: con su propio correo pasa, sin correo pasa (app vieja) y con el correo de otra persona no', async () => {
  const db = await cuenta('f4Col', 'colaborador');
  await assertSucceeds(setDoc(doc(db, 'solicitudes', 'so-f4c'), SO({ pideCorreo: correoCuenta('f4Col'), pideUid: 'f4Col', pideRol: 'colaborador' })));
  const vieja = SO({ pideUid: 'f4Col', pideRol: 'colaborador' }); delete vieja.pideCorreo;
  await assertSucceeds(setDoc(doc(db, 'solicitudes', 'so-f4d'), vieja));
  await assertFails(setDoc(doc(db, 'solicitudes', 'so-f4e'), SO({ pideCorreo: CORREOS.profesional, pideUid: 'f4Col', pideRol: 'colaborador' }))); });
await prueba('el Gerente (de prueba y con cuenta propia) SÍ crea un pedido de material (las reglas lo dejan y la pantalla ahora también)', async () => {
  await assertSucceeds(setDoc(doc(prueba_('gerente'), 'solicitudes', 'so-f4g'), SO({ pideRol: 'gerente', pideCorreo: CORREOS.gerente })));
  const db = await cuenta('f4Ger', 'gerente'); await assertSucceeds(setDoc(doc(db, 'solicitudes', 'so-f4h'), SO({ pideRol: 'gerente', pideCorreo: correoCuenta('f4Ger'), pideUid: 'f4Ger' }))); });
await prueba('una cuenta propia que solo pide sigue leyendo lo suyo por su pideUid (pedidos viejos sin correo) y no lo de otros', async () => {
  const db = await cuenta('f4Viejo', 'profesional');
  await sembrar(d => setDoc(doc(d, 'solicitudes', 'so-f4v'), { articulo: 'Guantes', cantidad: 1, pideUid: 'f4Viejo', pideRol: 'profesional', estado: 'pendiente', bodega: 'Riohacha' }));
  await assertSucceeds(getDocs(query(collection(db, 'solicitudes'), where('pideUid', '==', 'f4Viejo')))); await assertFails(getDocs(collection(db, 'solicitudes'))); await assertFails(getDoc(doc(db, 'solicitudes', 'so-f4b'))); });

console.log('Matriz, fase 5: quien compra no recibe lo que compró (compra uno, recibe otro)');
await limpiar();
await prueba('Bodega con el extra «compra» registra una compra y NO puede recibirla él mismo; otra persona de Bodega sí; la Jefe (cuenta propia) ya no recibe compras', async () => {
  const comp = await cuenta('f5Comp', 'asistente', { extras: ['compra'] }), otra = await cuenta('f5Otra', 'asistente'), jef = await cuenta('f5Jef', 'jefe');
  await sembrar(async d => { for (const i of [1, 2, 3]) await setDoc(doc(d, 'compras', 'co-f5' + i), compra({ estado: 'autorizado', historial: H1 })); });
  const compra5 = (uid, h) => ({ estado: 'comprado', proveedor: 'Ferretería', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', compradaPorCorreo: correoCuenta(uid), historial: h });
  for (const i of [1, 2, 3]) await assertSucceeds(updateDoc(doc(comp, 'compras', 'co-f5' + i), compra5('f5Comp', H2)));
  await assertFails(updateDoc(doc(comp, 'compras', 'co-f51'), { estado: 'recibido', entregadoA: 'Sofía', historial: H3 }));
  await assertSucceeds(updateDoc(doc(otra, 'compras', 'co-f51'), { estado: 'recibido', entregadoA: 'Sofía', historial: H3 }));
  await assertFails(updateDoc(doc(jef, 'compras', 'co-f52'), { estado: 'recibido', entregadoA: 'Sofía', historial: H3 })); });
await prueba('al comprar hay que dejar quién compró (compradaPorCorreo), y ese correo es el de quien compra: no el de otra persona ni vacío', async () => {
  const comp = await cuenta('f5Comp2', 'compras');
  await sembrar(async d => { for (const i of [4, 5, 6]) await setDoc(doc(d, 'compras', 'co-f5' + i), compra({ estado: 'autorizado', historial: H1 })); });
  const base = { estado: 'comprado', proveedor: 'Ferretería', valorReal: 100000, fechaCompra: '2026-11-25', factura: '', historial: H2 };
  await assertFails(updateDoc(doc(comp, 'compras', 'co-f54'), base));
  await assertFails(updateDoc(doc(comp, 'compras', 'co-f55'), Object.assign({ compradaPorCorreo: correoCuenta('otraPersona') }, base)));
  await assertFails(updateDoc(doc(comp, 'compras', 'co-f56'), Object.assign({ compradaPorCorreo: '' }, base)));
  await assertSucceeds(updateDoc(doc(comp, 'compras', 'co-f54'), Object.assign({ compradaPorCorreo: correoCuenta('f5Comp2') }, base))); });
await prueba('una compra vieja (sin quién compró) la sigue recibiendo Bodega', async () => {
  await sembrar(d => setDoc(doc(d, 'compras', 'co-f57'), compra({ estado: 'comprado', historial: H2 })));
  await assertSucceeds(updateDoc(doc(await cuenta('f5Bod', 'asistente'), 'compras', 'co-f57'), { estado: 'recibido', entregadoA: 'Sofía', historial: H3 })); });

console.log('Matriz, fase 6: la función «pideCarro» («Puede pedir un carro») que da la Jefe');
await limpiar();
await prueba('«pideCarro»: con «Sí» una persona con acceso a Vehículos (aunque sea «solo ver») pide un carro; con «No» el Conductor ya no; sin marca todo sigue como antes', async () => {
  const cns = await cuenta('f6Cns', 'consulta', { funciones: { pideCarro: true } }), cns0 = await cuenta('f6Cns0', 'consulta'), con = await cuenta('f6Con', 'conductor', { funciones: { pideCarro: false } }), con0 = await cuenta('f6Con0', 'conductor');
  await assertSucceeds(setDoc(doc(cns, 'reservas', 'rs-f6aaa'), RS('f6Cns', 'consulta')));
  await assertFails(setDoc(doc(cns0, 'reservas', 'rs-f6bbb'), RS('f6Cns0', 'consulta')));
  await assertFails(setDoc(doc(con, 'reservas', 'rs-f6ccc'), RS('f6Con', 'conductor')));
  await assertSucceeds(setDoc(doc(con0, 'reservas', 'rs-f6ddd'), RS('f6Con0', 'conductor'))); });
await prueba('«pideCarro» no sirve sin acceso a Vehículos (Colaborador, Bodega) y quien la tiene cancela su pedido mientras está pedida', async () => {
  await assertFails(setDoc(doc(await cuenta('f6Col', 'colaborador', { funciones: { pideCarro: true } }), 'reservas', 'rs-f6eee'), RS('f6Col', 'colaborador')));
  await assertFails(setDoc(doc(await cuenta('f6Bod', 'asistente', { funciones: { pideCarro: true } }), 'reservas', 'rs-f6fff'), RS('f6Bod', 'asistente')));
  const cns = await cuenta('f6Cns', 'consulta', { funciones: { pideCarro: true } });
  await assertSucceeds(updateDoc(doc(cns, 'reservas', 'rs-f6aaa'), { estado: 'cancelada', canceladaPor: 'Persona', canceladaEn: '2026-11-26' })); });
await prueba('solo el Administrador da o quita «pideCarro» (con valor verdadero o falso); la Jefe ya no', async () => {
  await cuenta('f6Obj', 'profesional'); const adm = await cuenta('f6Adm', 'admin');
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'f6Obj'), { funciones: { pideCarro: true, registraSalidas: false } }));
  await assertFails(updateDoc(doc(adm, 'usuarios', 'f6Obj'), { funciones: { pideCarro: 'si' } }));
  await assertFails(updateDoc(doc(await cuenta('f6Jef', 'jefe'), 'usuarios', 'f6Obj'), { funciones: { pideCarro: true } }));
  await assertFails(updateDoc(doc(await cuenta('f6Bod2', 'asistente'), 'usuarios', 'f6Obj'), { funciones: { pideCarro: true } })); });

console.log('Fase 19: fotos tomadas con la cámara de la app (fotoInfo y servidorEn, opcionales)');
await limpiar();
// fotoInfo = cuándo, dónde (coordenadas INVENTADAS), por qué no hay GPS y si se tomó en la app. servidorEn = hora del servidor (no se puede inventar).
// Una hora de servidor inventada y fija. Con `new Date()` (la hora de ahora) a veces coincidía con la hora real del servidor y la prueba fallaba sola.
const FECHA_FALSA = new Date('2020-01-01T00:00:00Z');
const INFO = o => Object.assign({ tomadaEn: '2026-11-25T10:00:00.000Z', lat: 11.5, lon: -72.9, precision: 12, gps: 'ok', origen: 'camara' }, o);
const SIN_GPS = { tomadaEn: '2026-11-25T10:00:00.000Z', lat: null, lon: null, precision: null, gps: 'negado', origen: 'camara' };
await sembrarCA('ve-ca1'); await sembrarT(correoCuenta('caUno'));
await prueba('Novedad con foto de la cámara: pasa con fotoInfo y servidorEn válidos, con un registro viejo (sin ninguno de los dos) y sin GPS', async () => {
  const con = await cuenta('caUno', 'conductor');
  await assertSucceeds(setDoc(doc(con, 'novedades', 'no-fi1'), NOV({ fotoInfo: INFO(), servidorEn: serverTimestamp() })));
  await assertSucceeds(setDoc(doc(con, 'novedades', 'no-fi2'), NOV()));
  await assertSucceeds(setDoc(doc(con, 'novedades', 'no-fi3'), NOV({ fotoInfo: SIN_GPS, servidorEn: serverTimestamp() })));
  await assertSucceeds(setDoc(doc(con, 'novedades', 'no-fi4'), NOV({ fotoInfo: INFO({ origen: 'archivo', gps: 'no-hay', lat: null, lon: null, precision: null }), servidorEn: serverTimestamp() }))); });
await prueba('Novedad: servidorEn inventado (hora del teléfono, de ayer o un texto) se niega', async () => {
  const con = await cuenta('caUno', 'conductor');
  await assertFails(setDoc(doc(con, 'novedades', 'no-fi5'), NOV({ fotoInfo: INFO(), servidorEn: FECHA_FALSA })));
  await assertFails(setDoc(doc(con, 'novedades', 'no-fi6'), NOV({ fotoInfo: INFO(), servidorEn: Timestamp.fromDate(new Date(Date.now() - 86400000)) })));
  await assertFails(setDoc(doc(con, 'novedades', 'no-fi7'), NOV({ fotoInfo: INFO(), servidorEn: '2026-11-25T10:00:00Z' })));
  await assertFails(setDoc(doc(con, 'novedades', 'no-fi8'), NOV({ servidorEn: FECHA_FALSA }))); });
await prueba('Novedad: fotoInfo con claves de más (el texto del sello), claves de menos o valores malos se niega', async () => {
  const con = await cuenta('caUno', 'conductor'), ok_ = serverTimestamp;
  for (const [n, info] of [['a', INFO({ sello: ['x'] })], ['b', INFO({ tomadas: {} })], ['c', INFO({ gps: 'quizas' })], ['d', INFO({ origen: 'otro' })], ['e', INFO({ lat: '11.5' })], ['f', INFO({ lat: 91 })], ['g', INFO({ lon: -181 })], ['h', INFO({ precision: -1 })], ['i', INFO({ tomadaEn: 20261125 })], ['j', INFO({ tomadaEn: 'x'.repeat(41) })], ['k', 'hola'], ['l', ['a']]])
    await assertFails(setDoc(doc(con, 'novedades', 'no-fm-' + n), NOV({ fotoInfo: info, servidorEn: ok_() })));
  const falta = INFO(); delete falta.precision;
  await assertFails(setDoc(doc(con, 'novedades', 'no-fm-z'), NOV({ fotoInfo: falta, servidorEn: ok_() }))); });
await prueba('Tanqueo con foto de la cámara: pasa con datos válidos y sin ellos; se niega con servidorEn inventado o claves de más', async () => {
  const con = await cuenta('caUno', 'conductor'), TQ2 = o => TQ(Object.assign({ conductorCorreo: correoCuenta('caUno') }, o));
  await assertSucceeds(setDoc(doc(con, 'tanqueos', 'ta-fi1'), TQ2({ fotoInfo: INFO(), servidorEn: serverTimestamp() })));
  await assertSucceeds(setDoc(doc(con, 'tanqueos', 'ta-fi2'), TQ2({})));
  await assertSucceeds(setDoc(doc(con, 'tanqueos', 'ta-fi3'), TQ2({ fotoInfo: SIN_GPS, servidorEn: serverTimestamp() })));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-fi4'), TQ2({ fotoInfo: INFO(), servidorEn: FECHA_FALSA })));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-fi5'), TQ2({ fotoInfo: INFO({ sello: ['x'] }), servidorEn: serverTimestamp() })));
  await assertFails(setDoc(doc(con, 'tanqueos', 'ta-fi6'), TQ2({ fotoInfo: INFO({ gps: 'quizas' }), servidorEn: serverTimestamp() }))); });
await prueba('Salida y llegada con fotos de la cámara: pasa con datos válidos y sin ellos; se niega con servidorEn inventado o claves de más', async () => {
  const con = await cuenta('caUno', 'conductor');
  for (const id of ['ve-fi1', 've-fi2', 've-fi3', 've-fi4']) await sembrarCA(id);
  const sale = (id, ent, extra) => lote(con, b => { b.update(doc(con, 'vehiculos', id), { estado: 'en-uso', km: 1100, historial: H2, ultimaEntrega: ent }); b.set(doc(con, 'entregas', ent), ENT(Object.assign({ vehiculoId: id }, extra))); });
  await assertSucceeds(sale('ve-fi1', 'en-fi1', { fotoInfo: INFO(), servidorEn: serverTimestamp() }));
  await assertSucceeds(sale('ve-fi2', 'en-fi2', {}));
  await assertFails(sale('ve-fi3', 'en-fi3', { fotoInfo: INFO(), servidorEn: FECHA_FALSA }));
  await assertFails(sale('ve-fi4', 'en-fi4', { fotoInfo: INFO({ sello: ['x'] }), servidorEn: serverTimestamp() })); });
await prueba('Salida con reserva aprobada y con fotos de la cámara: sigue pasando (no se pasa del límite de lecturas de las reglas) y niega el servidorEn falso', async () => {
  await sembrar(async d => { for (const [v, dueno] of [['ve-fr1', 'fiRs1'], ['ve-fr2', 'fiRs2']]) { await setDoc(doc(d, 'vehiculos', v), VE14({ conductorCorreo: correoCuenta(dueno) }));
    await setDoc(doc(d, 'reservas', 'rs-' + v), RS('rsEn0', 'carros', { estado: 'aprobada', vehiculoId: v, placa: 'ABC123', conductor: 'Persona', conductorCorreo: correoCuenta(dueno) })); } });
  await assertSucceeds(salidaConReserva('fiRs1', 've-fr1', 'rs-ve-fr1', 'en-fr1', { fotoInfo: INFO(), servidorEn: serverTimestamp() }));
  await assertFails(salidaConReserva('fiRs2', 've-fr2', 'rs-ve-fr2', 'en-fr2', { fotoInfo: INFO(), servidorEn: FECHA_FALSA })); });
await prueba('Factura de una compra: al registrarla (autorizada o sin autorización) acepta fotoInfo y servidorEn válidos y niega los falsos', async () => {
  await sembrar(async db => { for (const i of [1, 2, 3]) await setDoc(doc(db, 'compras', 'co-fi' + i), compra({ estado: 'autorizado', valorAprox: 1000000 })); });
  const cmp = await cuenta('fiCom', 'compras'), paga = extra => Object.assign({ estado: 'comprado', proveedor: 'X', valorReal: 50000, fechaCompra: '2026-11-25', factura: FOTO, compradaPorCorreo: correoCuenta('fiCom'), historial: H1 }, extra);
  await assertSucceeds(updateDoc(doc(cmp, 'compras', 'co-fi1'), paga({ fotoInfo: INFO(), servidorEn: serverTimestamp() })));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-fi2'), paga({ fotoInfo: INFO(), servidorEn: FECHA_FALSA })));
  await assertFails(updateDoc(doc(cmp, 'compras', 'co-fi3'), paga({ fotoInfo: INFO({ sello: ['x'] }), servidorEn: serverTimestamp() })));
  await assertSucceeds(updateDoc(doc(cmp, 'compras', 'co-fi3'), paga({})));
  const sin = extra => nueva(correoCuenta('fiCom'), Object.assign({ estado: 'sin-autorizar', pideRol: 'compras', pideUid: 'fiCom', valorAprox: 15, lineas: [], cotizaciones: [], factura: FOTO }, extra));
  await assertSucceeds(setDoc(doc(cmp, 'compras', 'co-fi4'), sin({ fotoInfo: INFO(), servidorEn: serverTimestamp() })));
  await assertSucceeds(setDoc(doc(cmp, 'compras', 'co-fi5'), sin({})));
  await assertFails(setDoc(doc(cmp, 'compras', 'co-fi6'), sin({ fotoInfo: INFO(), servidorEn: FECHA_FALSA })));
  await assertFails(setDoc(doc(cmp, 'compras', 'co-fi7'), sin({ fotoInfo: INFO({ gps: 'x' }), servidorEn: serverTimestamp() }))); });
await prueba('Lista firmada de una reunión: el acta acepta fotoInfo y servidorEn válidos y niega los falsos', async () => {
  const db = await cuenta('fiAdm', 'administrativo');
  await sembrar(async d => { for (const i of [1, 2, 3]) { await setDoc(doc(d, 'reuniones', 're-fi' + i), { comunidad: 'X', fecha: '2020-01-01', estado: 'programada', historial: H1 });
    await setDoc(doc(d, 'necesidades', 'ne-fi' + i), { reunionId: 're-fi' + i, tipo: 'acta', responsableRol: 'administrativo', estado: 'pendiente', fechaReunion: '2020-01-01' }); } });
  const acta = (i, extra) => lote(db, b => { b.update(doc(db, 'reuniones', 're-fi' + i), { estado: 'realizada', historial: H2, actaId: 'ne-fi' + i });
    b.update(doc(db, 'necesidades', 'ne-fi' + i), Object.assign({ estado: 'listo', por: 'Natalia', en: '2026-11-20', acta: { asistentes: 10, foto: FOTO } }, extra)); });
  await assertFails(acta(1, { fotoInfo: INFO(), servidorEn: FECHA_FALSA }));
  await assertFails(acta(1, { fotoInfo: INFO({ sello: ['x'] }), servidorEn: serverTimestamp() }));
  await assertSucceeds(acta(1, { fotoInfo: INFO(), servidorEn: serverTimestamp() }));
  await assertSucceeds(acta(2, {})); });

console.log('Fase 20: sedes (Bogotá, Riohacha y Guamal) y permiso extra «todasSedes»');
await limpiar();
const C_HERNAN = 'conductor.riohacha.hernan.brito@example.com', C_YESID = 'conductor.guamal.yesid.pabon@example.com';
const C_ANA = 'carros.riohacha.ana.fuentes@example.com', C_EDWIN = 'carros.guamal.edwin.castano@example.com';
const C_KEVIN = 'equipos.riohacha.kevin.solano@example.com', C_MONICA = 'equipos.guamal.monica.rangel@example.com';
const dbHernan = comoPrueba('uid-hernan', C_HERNAN), dbAna = comoPrueba('uid-ana', C_ANA), dbEdwin = comoPrueba('uid-edwin', C_EDWIN);
const dbKevin = comoPrueba('uid-kevin', C_KEVIN), dbMonica = comoPrueba('uid-monica', C_MONICA);
await sembrar(async d => {
  await setDoc(doc(d, 'vehiculos', 've-s-bog'), CA({ placa: 'BOG111', sede: 'Bogotá', conductor: 'Oscar Farfán', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'vehiculos', 've-s-rio'), CA({ placa: 'RIO222', sede: 'Riohacha', conductor: 'Hernán Brito', conductorCorreo: C_HERNAN }));
  await setDoc(doc(d, 'vehiculos', 've-s-gua'), CA({ placa: 'GUA333', sede: 'Guamal', conductor: 'Yesid Pabón', conductorCorreo: C_YESID }));
  await setDoc(doc(d, 'novedades', 'no-s-bog'), NOV({ vehiculoId: 've-s-bog', placa: 'BOG111', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'novedades', 'no-s-rio'), NOV({ vehiculoId: 've-s-rio', placa: 'RIO222', sede: 'Riohacha', conductorCorreo: C_HERNAN }));
  await setDoc(doc(d, 'novedades', 'no-s-gua'), NOV({ vehiculoId: 've-s-gua', placa: 'GUA333', sede: 'Guamal', conductorCorreo: C_YESID }));
  await setDoc(doc(d, 'tanqueos', 'ta-s-bog'), TQ({ vehiculoId: 've-s-bog', placa: 'BOG111', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'tanqueos', 'ta-s-rio'), TQ({ vehiculoId: 've-s-rio', placa: 'RIO222', sede: 'Riohacha', conductorCorreo: C_HERNAN }));
  await setDoc(doc(d, 'tanqueos', 'ta-s-gua'), TQ({ vehiculoId: 've-s-gua', placa: 'GUA333', sede: 'Guamal', conductorCorreo: C_YESID }));
  await setDoc(doc(d, 'entregas', 'en-s-bog'), ENT({ vehiculoId: 've-s-bog', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'entregas', 'en-s-rio'), ENT({ vehiculoId: 've-s-rio', sede: 'Riohacha', conductorCorreo: C_HERNAN }));
  await setDoc(doc(d, 'entregas', 'en-s-gua'), ENT({ vehiculoId: 've-s-gua', sede: 'Guamal', conductorCorreo: C_YESID }));
  await setDoc(doc(d, 'reservas', 'rs-s-bog'), RS('sPideB', 'conductor', { sede: 'Bogotá', pideCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'reservas', 'rs-s-rio'), RS('sPideR', 'conductor', { sede: 'Riohacha', pideCorreo: C_HERNAN }));
  await setDoc(doc(d, 'reservas', 'rs-s-gua'), RS('sPideG', 'conductor', { sede: 'Guamal', pideCorreo: C_YESID }));
  await setDoc(doc(d, 'equipos', 'eq-s-bog'), EQ11({ serial: 'SBOG', sede: 'Bogotá' }));
  await setDoc(doc(d, 'equipos', 'eq-s-rio'), EQ11({ serial: 'SRIO', sede: 'Riohacha' }));
  await setDoc(doc(d, 'equipos', 'eq-s-gua'), EQ11({ serial: 'SGUA', sede: 'Guamal' }));
  await setDoc(doc(d, 'hojas', 'ac901'), { numero: 901, porRol: 'equipos', sede: 'Bogotá', revision: 'pendiente', devoluciones: [], persona: 'Persona Uno', cedula: '123456', equipos: [{ serial: 'SBOG' }], otros: [], firmaPersona: PNG });
  await setDoc(doc(d, 'hojas', 'ac902'), { numero: 902, porRol: 'equipos', sede: 'Riohacha', revision: 'pendiente', devoluciones: [], persona: 'Persona Dos', cedula: '123456', equipos: [{ serial: 'SRIO' }], otros: [], firmaPersona: PNG });
  await setDoc(doc(d, 'hojas', 'ac903'), { numero: 903, porRol: 'equipos', sede: 'Guamal', revision: 'pendiente', devoluciones: [], persona: 'Persona Tres', cedula: '123456', equipos: [{ serial: 'SGUA' }], otros: [], firmaPersona: PNG });
  await setDoc(doc(d, 'tareasEq', 'ta-s-bog'), { equipoId: 'eq-s-bog', serial: 'SBOG', sede: 'Bogotá', tipo: 'mantenimiento', estado: 'pendiente', pidioRol: 'soporte' });
  await setDoc(doc(d, 'tareasEq', 'ta-s-rio'), { equipoId: 'eq-s-rio', serial: 'SRIO', sede: 'Riohacha', tipo: 'mantenimiento', estado: 'pendiente', pidioRol: 'soporte' });
  await setDoc(doc(d, 'tareasEq', 'ta-s-gua'), { equipoId: 'eq-s-gua', serial: 'SGUA', sede: 'Guamal', tipo: 'mantenimiento', estado: 'pendiente', pidioRol: 'soporte' });
});
await prueba('Sedes (1): Conductor de Riohacha (Hernán) lee solo su carro de Riohacha; no lee carros de Bogotá ni de Guamal', async () => {
  await assertSucceeds(getDoc(doc(dbHernan, 'vehiculos', 've-s-rio')));
  await assertFails(getDoc(doc(dbHernan, 'vehiculos', 've-s-bog')));
  await assertFails(getDoc(doc(dbHernan, 'vehiculos', 've-s-gua')));
  await assertFails(getDocs(collection(dbHernan, 'vehiculos')));
  const r = await assertSucceeds(getDocs(query(collection(dbHernan, 'vehiculos'), where('conductorCorreo', '==', C_HERNAN))));
  if (r.size !== 1) throw new Error('esperaba 1 carro y llegaron ' + r.size);
  await assertSucceeds(setDoc(doc(dbHernan, 'reservas', 'rs-hernan1'), RS('h', 'conductor', { pideCorreo: C_HERNAN, sede: 'Riohacha' })));
  await assertFails(setDoc(doc(dbHernan, 'reservas', 'rs-hernan2'), RS('h', 'conductor', { pideCorreo: C_HERNAN, sede: 'Bogotá' }))); });
await prueba('Sedes (2): Transporte de Guamal (Edwin) lee solo Guamal y no aprueba una reserva de Riohacha ni usa un carro de otra sede', async () => {
  for (const col of ['vehiculos', 'novedades', 'tanqueos', 'entregas', 'reservas']) {
    const okG = await assertSucceeds(getDocs(query(collection(dbEdwin, col), where('sede', '==', 'Guamal'))));
    if (okG.size < 1) throw new Error('Guamal vacío en ' + col);
    await assertFails(getDocs(collection(dbEdwin, col)));
    await assertFails(getDocs(query(collection(dbEdwin, col), where('sede', '==', 'Riohacha'))));
    await assertFails(getDocs(query(collection(dbEdwin, col), where('sede', '==', 'Bogotá'))));
  }
  await assertFails(getDoc(doc(dbEdwin, 'vehiculos', 've-s-bog')));
  await assertFails(getDoc(doc(dbEdwin, 'vehiculos', 've-s-rio')));
  await assertSucceeds(getDoc(doc(dbEdwin, 'vehiculos', 've-s-gua')));
  // No aprueba reserva de Riohacha; no aprueba reserva de Guamal con carro de Bogotá; sí con carro de Guamal.
  await assertFails(updateDoc(doc(dbEdwin, 'reservas', 'rs-s-rio'), APRUEBA('ed', { vehiculoId: 've-s-rio', placa: 'RIO222', conductor: 'Hernán Brito', conductorCorreo: C_HERNAN, decideCorreo: C_EDWIN })));
  await assertFails(updateDoc(doc(dbEdwin, 'reservas', 'rs-s-gua'), APRUEBA('ed', { vehiculoId: 've-s-bog', placa: 'BOG111', conductor: 'Oscar Farfán', conductorCorreo: CORREOS.conductor, decideCorreo: C_EDWIN })));
  await assertSucceeds(updateDoc(doc(dbEdwin, 'reservas', 'rs-s-gua'), APRUEBA('ed', { vehiculoId: 've-s-gua', placa: 'GUA333', conductor: 'Yesid Pabón', conductorCorreo: C_YESID, decideCorreo: C_EDWIN })));
  // Ana (Riohacha) lee solo Riohacha, revisa novedad de Riohacha y no la de Bogotá; tampoco cambia sede del carro.
  await assertSucceeds(getDocs(query(collection(dbAna, 'vehiculos'), where('sede', '==', 'Riohacha'))));
  await assertFails(updateDoc(doc(dbAna, 'novedades', 'no-s-bog'), { costo: 1000, revisada: true, revisadaPor: 'Ana', revisadaEn: '2026-11-26', nota: 'ok' }));
  await assertSucceeds(updateDoc(doc(dbAna, 'novedades', 'no-s-rio'), { costo: 1000, revisada: true, revisadaPor: 'Ana', revisadaEn: '2026-11-26', nota: 'ok' }));
  await assertFails(updateDoc(doc(dbAna, 'vehiculos', 've-s-rio'), { sede: 'Bogotá', historial: H2 })); });
await prueba('Sedes (3): Wilson Muñoz (Transporte con extra «todasSedes») lee las 3 sedes sin filtro y aprueba con carro de la misma sede', async () => {
  const wilson = prueba_('carros');
  for (const col of ['vehiculos', 'novedades', 'tanqueos', 'entregas', 'reservas']) {
    const r = await assertSucceeds(getDocs(collection(wilson, col)));
    if (r.size < 3) throw new Error('Wilson esperaba 3+ en ' + col + ' y llegaron ' + r.size);
  }
  await assertFails(updateDoc(doc(wilson, 'reservas', 'rs-s-rio'), APRUEBA('w', { vehiculoId: 've-s-bog', placa: 'BOG111', conductor: 'Oscar Farfán', conductorCorreo: CORREOS.conductor, decideCorreo: CORREOS.carros })));
  await assertSucceeds(updateDoc(doc(wilson, 'reservas', 'rs-s-rio'), APRUEBA('w', { vehiculoId: 've-s-rio', placa: 'RIO222', conductor: 'Hernán Brito', conductorCorreo: C_HERNAN, decideCorreo: CORREOS.carros }))); });
await prueba('Sedes (4): Encargado de Riohacha (Kevin) lee y crea solo en Riohacha; Fabián solo Bogotá; Mónica solo Guamal', async () => {
  for (const col of ['equipos', 'hojas', 'tareasEq']) {
    await assertSucceeds(getDocs(query(collection(dbKevin, col), where('sede', '==', 'Riohacha'))));
    await assertFails(getDocs(collection(dbKevin, col)));
    await assertFails(getDocs(query(collection(dbKevin, col), where('sede', '==', 'Bogotá'))));
    await assertSucceeds(getDocs(query(collection(prueba_('equipos'), col), where('sede', '==', 'Bogotá'))));
    await assertFails(getDocs(query(collection(prueba_('equipos'), col), where('sede', '==', 'Riohacha'))));
    await assertSucceeds(getDocs(query(collection(dbMonica, col), where('sede', '==', 'Guamal'))));
  }
  await assertFails(getDoc(doc(dbKevin, 'equipos', 'eq-s-bog')));
  await assertSucceeds(getDoc(doc(dbKevin, 'equipos', 'eq-s-rio')));
  await assertFails(setDoc(doc(dbKevin, 'equipos', 'eq-kevbog1'), EQ11({ serial: 'KBOG', sede: 'Bogotá' })));
  await assertFails(setDoc(doc(dbKevin, 'equipos', 'eq-kevsin1'), EQ11({ serial: 'KSIN', sede: 'Medellín' })));
  await assertSucceeds(setDoc(doc(dbKevin, 'equipos', 'eq-kevrio1'), EQ11({ serial: 'KRIO', sede: 'Riohacha' })));
  await assertFails(updateDoc(doc(dbKevin, 'tareasEq', 'ta-s-bog'), { estado: 'hecha', hechaPor: 'Kevin', hechaEn: '2026-11-26', resultado: 'Listo' }));
  await assertSucceeds(updateDoc(doc(dbKevin, 'tareasEq', 'ta-s-rio'), { estado: 'hecha', hechaPor: 'Kevin', hechaEn: '2026-11-26', resultado: 'Listo' })); });
await prueba('Sedes (5): Soporte (Ángel) lee equipos, actas y tareas de las 3 sedes y revisa actas de cualquier sede', async () => {
  const sop = prueba_('soporte');
  for (const col of ['equipos', 'hojas', 'tareasEq']) {
    const r = await assertSucceeds(getDocs(collection(sop, col)));
    if (r.size < 3) throw new Error('Soporte esperaba 3+ en ' + col + ' y llegaron ' + r.size);
  }
  await assertSucceeds(updateDoc(doc(sop, 'hojas', 'ac902'), { revision: 'ok', revisadaPor: 'Ángel Ortiz', revisadaEn: '2026-11-26', notaRevision: '' }));
  await assertSucceeds(setDoc(doc(sop, 'tareasEq', 'ta-sop-g'), { equipoId: 'eq-s-gua', serial: 'SGUA', sede: 'Guamal', tipo: 'backup', estado: 'pendiente', pidioRol: 'soporte' }));
  await assertFails(setDoc(doc(sop, 'tareasEq', 'ta-sop-x'), { equipoId: 'eq-s-gua', serial: 'SGUA', sede: 'Cali', tipo: 'backup', estado: 'pendiente', pidioRol: 'soporte' })); });
await prueba('Sedes (6): Jefe lee todo y cambia la sede de un equipo; el Encargado no cambia la sede y un equipo de baja no se traslada', async () => {
  const jef = await cuenta('sedJef', 'jefe'), encR = await cuenta('sedEncR', 'equipos', { sede: 'Riohacha' });
  await assertSucceeds(getDocs(collection(jef, 'equipos'))); await assertSucceeds(getDocs(collection(jef, 'vehiculos')));
  await assertFails(updateDoc(doc(encR, 'equipos', 'eq-s-rio'), { sede: 'Guamal', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-s-rio'), { sede: 'Cali', historial: H2 }));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-s-rio'), { sede: 'Guamal' }));
  await assertSucceeds(updateDoc(doc(jef, 'equipos', 'eq-s-rio'), { sede: 'Guamal', historial: H2 }));
  await sembrar(d => setDoc(doc(d, 'equipos', 'eq-s-baja'), EQ11({ serial: 'SBAJA', estado: 'baja', sede: 'Bogotá' })));
  await assertFails(updateDoc(doc(jef, 'equipos', 'eq-s-baja'), { sede: 'Riohacha', historial: H2 })); });
await prueba('Sedes (7): cuenta propia con sede Guamal (autoriza) lee solo Guamal; el Administrador cambia sede y extra «todasSedes» (solo válido para carros/equipos)', async () => {
  const adm = await cuenta('sedAdm2', 'admin'), traG = await cuenta('sedTraG', 'carros', { sede: 'Guamal' }), traTodas = await cuenta('sedTraT', 'carros', { sede: 'Guamal', extras: ['todasSedes'] });
  const condFalsoTodas = await cuenta('sedConT', 'conductor', { sede: 'Guamal', extras: ['todasSedes'] });
  await assertSucceeds(getDocs(query(collection(traG, 'vehiculos'), where('sede', '==', 'Guamal'))));
  await assertFails(getDocs(collection(traG, 'vehiculos')));
  await assertFails(getDoc(doc(traG, 'vehiculos', 've-s-bog')));
  await assertSucceeds(getDocs(collection(traTodas, 'vehiculos')));
  await assertFails(getDocs(collection(condFalsoTodas, 'vehiculos')));
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'sedTraG'), { sede: 'Riohacha' }));
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'sedTraG'), { extras: ['todasSedes'] }));
  await assertFails(updateDoc(doc(adm, 'usuarios', 'sedTraG'), { sede: 'Medellín' }));
  await assertSucceeds(setDoc(doc(adm, 'invitaciones', 'inv.sede@correo-inventado.test'), inv({ rol: 'carros', sede: 'Riohacha', extras: ['todasSedes'] })));
  await assertFails(setDoc(doc(adm, 'invitaciones', 'inv.mala@correo-inventado.test'), inv({ rol: 'carros', sede: 'Medellín' }))); });

console.log('Fase D3: informes semanales de coordinadores y TI (informesSemanales e informeSemanal)');
await limpiar();
const INF_S = (autor, o = {}) => Object.assign({
  autor, nombre: 'Margaret Pulido', cargo: 'Coordinador SGI', area: 'SGI y HSE',
  semanaIni: '2026-12-02', semanaFin: '2026-12-08',
  hecho: 'Se cerraron las visitas de seguimiento ambiental.', pendiente: 'Consolidar acta final.',
  problemas: '', recomendaciones: 'Confirmar EPP con anticipación.', temas: 'Cronograma de auditoría.',
  cifras: [{ t: 'Inspecciones', v: '5' }], estado: 'borrador',
  creado: serverTimestamp(), actualizado: serverTimestamp(), enviado: null
}, o);
const C_MILENA = 'profesional.milena.bermudez@example.com';
const dbMilena = comoPrueba('uid-milena', C_MILENA);
const ID_MARG = '2026-12-02_profesional-margaret-pulido-example-com';
const ID_MAUR = '2026-12-02_coordcompras-mauricio-giraldo-example-com';

await prueba('D3 (1): autor con permiso (Margaret de prueba) crea borrador, lo edita, lo envía y vuelve a editarlo; sin permiso (Milena) no crea', async () => {
  const marg = prueba_('profesional');
  await assertSucceeds(setDoc(doc(marg, 'informesSemanales', ID_MARG), INF_S(CORREOS.profesional)));
  await assertSucceeds(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { pendiente: 'Acta y charlas HSE.', actualizado: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { estado: 'enviado', actualizado: serverTimestamp(), enviado: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { problemas: 'Faltaron 2 pares de botas.', actualizado: serverTimestamp() }));
  // No puede devolver un informe enviado a borrador ni borrarlo ya enviado.
  await assertFails(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { estado: 'borrador', enviado: null, actualizado: serverTimestamp() }));
  await assertFails(deleteDoc(doc(marg, 'informesSemanales', ID_MARG)));
  // Milena (Profesional SGI, sin informeSemanal) no puede crear informe.
  await assertFails(setDoc(doc(dbMilena, 'informesSemanales', '2026-12-02_profesional-milena-bermudez-example-com'), INF_S(C_MILENA, { nombre: 'Milena Bermúdez' })));
});
await prueba('D3 (2): otro coordinador no lee ni edita ni borra el informe ajeno; cada autor lee solo el suyo (con filtro); Jefe y Gerente leen todos', async () => {
  const marg = prueba_('profesional'), maur = prueba_('coordcompras'), ger = prueba_('gerente'), jef = prueba_('jefe');
  await assertSucceeds(setDoc(doc(maur, 'informesSemanales', ID_MAUR), INF_S(CORREOS.coordcompras, { nombre: 'Mauricio Giraldo', cargo: 'Coord. Compras', area: 'Abastecimiento', estado: 'enviado', enviado: serverTimestamp() })));
  await assertSucceeds(getDoc(doc(marg, 'informesSemanales', ID_MARG)));
  await assertSucceeds(getDocs(query(collection(marg, 'informesSemanales'), where('autor', '==', CORREOS.profesional))));
  await assertFails(getDocs(collection(marg, 'informesSemanales')));
  await assertFails(getDoc(doc(marg, 'informesSemanales', ID_MAUR)));
  await assertFails(getDocs(query(collection(marg, 'informesSemanales'), where('autor', '==', CORREOS.coordcompras))));
  await assertFails(updateDoc(doc(marg, 'informesSemanales', ID_MAUR), { hecho: 'Cambio ajeno', actualizado: serverTimestamp() }));
  await assertFails(deleteDoc(doc(marg, 'informesSemanales', ID_MAUR)));
  const lg = await assertSucceeds(getDocs(collection(ger, 'informesSemanales')));
  const lj = await assertSucceeds(getDocs(collection(jef, 'informesSemanales')));
  if (lg.size !== 2 || lj.size !== 2) throw new Error(`esperaba 2 informes para Gerente/Jefe y llegaron ${lg.size}/${lj.size}`);
});
await prueba('D3 (3): borrador sí lo puede borrar el autor (y la Jefe de prueba borra cualquiera); un informe enviado ajeno no lo borra la Jefe con cuenta propia', async () => {
  const maur = prueba_('coordcompras'), jef = await cuenta('d3JefDel', 'jefe'), jp = prueba_('jefe');
  const idBorr = '2026-11-25_coordcompras-mauricio-giraldo-example-com';
  await assertSucceeds(setDoc(doc(maur, 'informesSemanales', idBorr), INF_S(CORREOS.coordcompras, { nombre: 'Mauricio Giraldo', semanaIni: '2026-11-25', semanaFin: '2026-12-01', estado: 'borrador', enviado: null })));
  await assertSucceeds(deleteDoc(doc(maur, 'informesSemanales', idBorr)));
  await assertFails(deleteDoc(doc(jef, 'informesSemanales', ID_MAUR)));
  await assertSucceeds(deleteDoc(doc(jp, 'informesSemanales', ID_MAUR)));
});
await prueba('D3 (4): no se puede cambiar autor, semanaIni ni creado; no se puede crear a nombre de otro correo ni con ID distinto de semanaIni', async () => {
  const marg = prueba_('profesional');
  await assertFails(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { autor: CORREOS.coordcompras, actualizado: serverTimestamp() }));
  await assertFails(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { semanaIni: '2026-11-25', actualizado: serverTimestamp() }));
  await assertFails(updateDoc(doc(marg, 'informesSemanales', ID_MARG), { creado: serverTimestamp(), actualizado: serverTimestamp() }));
  await assertFails(setDoc(doc(marg, 'informesSemanales', '2026-11-25_otro-correo'), INF_S(CORREOS.coordcompras, { semanaIni: '2026-11-25', semanaFin: '2026-12-01' })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', '2026-11-18_profesional-margaret-pulido-example-com'), INF_S(CORREOS.profesional, { semanaIni: '2026-11-25', semanaFin: '2026-12-01' })));
});
await prueba('D3 (5): textos > 2000 caracteres, claves extra, hecho vacío al enviar, > 10 cifras y timestamps inventados se niegan', async () => {
  const marg = prueba_('profesional'), idBase = '2026-11-18_profesional-margaret-pulido-example-com';
  const base = o => INF_S(CORREOS.profesional, Object.assign({ semanaIni: '2026-11-18', semanaFin: '2026-11-24' }, o));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ hecho: 'a'.repeat(2001) })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ pendiente: 'b'.repeat(2001) })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ problemas: 'c'.repeat(2001) })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ recomendaciones: 'd'.repeat(2001) })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ temas: 'e'.repeat(2001) })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ claveExtra: 'no' })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ estado: 'enviado', hecho: '   ', enviado: serverTimestamp() })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ cifras: Array.from({ length: 11 }, (_, i) => ({ t: 'C' + i, v: '1' })) })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ cifras: [{ t: 'X', v: '1', extra: 2 }] })));
  await assertFails(setDoc(doc(marg, 'informesSemanales', idBase), base({ creado: FECHA_FALSA })));
  // Con exactamente 2000 caracteres y 10 cifras válidas sí pasa.
  await assertSucceeds(setDoc(doc(marg, 'informesSemanales', idBase), base({ hecho: 'a'.repeat(2000), cifras: Array.from({ length: 10 }, (_, i) => ({ t: 'Indicador ' + i, v: String(i) })) })));
  // Cambiarlo y enviarlo con todo lleno (textos de 2000 y 10 cifras) también pasa: la regla no se queda sin operaciones.
  const lleno = { hecho: 'h'.repeat(2000), pendiente: 'p'.repeat(2000), problemas: 'q'.repeat(2000), recomendaciones: 'r'.repeat(2000), temas: 't'.repeat(2000), cifras: Array.from({ length: 10 }, (_, i) => ({ t: 'Indicador largo número ' + i, v: '1.234.567 ' + i })) };
  await assertSucceeds(updateDoc(doc(marg, 'informesSemanales', idBase), Object.assign({ actualizado: serverTimestamp() }, lleno)));
  await assertSucceeds(updateDoc(doc(marg, 'informesSemanales', idBase), { estado: 'enviado', enviado: serverTimestamp(), actualizado: serverTimestamp() }));
});
await prueba('D3 (6): cuenta propia con función «informeSemanal» que da o quita el Administrador (y en plantillasRol)', async () => {
  const adm = await cuenta('d3Adm', 'admin'), col = await cuenta('d3Col', 'colaborador');
  const idCol = '2026-12-02_d3col-correo-inventado-test';
  await assertFails(setDoc(doc(col, 'informesSemanales', idCol), INF_S(correoCuenta('d3Col'), { nombre: 'Persona d3Col' })));
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'd3Col'), { funciones: { informeSemanal: true } }));
  await assertSucceeds(setDoc(doc(col, 'informesSemanales', idCol), INF_S(correoCuenta('d3Col'), { nombre: 'Persona d3Col' })));
  await assertSucceeds(updateDoc(doc(adm, 'usuarios', 'd3Col'), { funciones: { informeSemanal: false } }));
  await assertFails(updateDoc(doc(col, 'informesSemanales', idCol), { hecho: 'Sin permiso', actualizado: serverTimestamp() }));
  await assertFails(updateDoc(doc(adm, 'usuarios', 'd3Col'), { funciones: { informeSemanal: 'si' } }));
  await assertSucceeds(setDoc(doc(adm, 'plantillasRol', 'pl-d3'), { nombre: 'Coord con informe', rolBase: 'colaborador', permisos: {}, extras: [], funciones: { informeSemanal: true }, descripcion: '', activa: true, por: 'Admin', uid: 'd3Adm', en: '2026-12-09', version: 1 }));
});

console.log('Fase J: Administrador, Jefe que ve y aprueba, y clave temporal');
await limpiar();
await sembrar(async d => {
  await setDoc(doc(d, 'equipos', 'eq-fj1'), EQ11({ serial: 'FJ01', sede: 'Riohacha', bajaPedida: BP() }));
  await setDoc(doc(d, 'equipos', 'eq-fj2'), EQ11({ serial: 'FJ02', sede: 'Bogotá' }));
  await setDoc(doc(d, 'hojas', 'ac-fj1'), { numero: 801, porRol: 'equipos', sede: 'Bogotá', revision: 'pendiente', devoluciones: [], persona: 'Persona Uno', cedula: '123456', equipos: [{ serial: 'FJ01' }], otros: [], firmaPersona: PNG });
  await setDoc(doc(d, 'tareasEq', 'ta-fj1'), { equipoId: 'eq-fj2', serial: 'FJ02', sede: 'Bogotá', tipo: 'mantenimiento', estado: 'pendiente', pidioRol: 'soporte' });
  await setDoc(doc(d, 'vehiculos', 've-fj1'), CA({ placa: 'FJJ123', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'novedades', 'no-fj1'), NOV({ vehiculoId: 've-fj1', placa: 'FJJ123', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'entregas', 'en-fj1'), ENT({ vehiculoId: 've-fj1', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'tanqueos', 'ta-fj1'), TQ({ vehiculoId: 've-fj1', placa: 'FJJ123', sede: 'Bogotá', conductorCorreo: CORREOS.conductor }));
  await setDoc(doc(d, 'reservas', 'rs-fj1'), RS('fjPide', 'conductor', { sede: 'Bogotá' }));
  await setDoc(doc(d, 'buzon', 'bz-fj1'), { asunto: 'Reunión nueva', texto: 'Convocatoria a reunión en comunidad.', fecha: '2026-12-10T10:00:00Z' });
  await setDoc(doc(d, 'reuniones', 're-fj1'), { comunidad: 'Comunidad FJ', fecha: '2020-01-01', estado: 'programada', historial: H1 });
  await setDoc(doc(d, 'necesidades', 'ne-fj-ref'), { reunionId: 're-fj1', tipo: 'refrigerios', responsableRol: 'jefe', estado: 'pendiente', informes: [] });
  await setDoc(doc(d, 'necesidades', 'ne-fj-log'), { reunionId: 're-fj1', tipo: 'logistica', responsableRol: 'logistica', estado: 'pendiente', items: [{ t: 'Sillas', ok: false }], informes: [] });
  await setDoc(doc(d, 'necesidades', 'ne-fj-act'), { reunionId: 're-fj1', tipo: 'acta', responsableRol: 'administrativo', estado: 'pendiente', fechaReunion: '2020-01-01' });
  await setDoc(doc(d, 'articulos', 'ar-fj1'), AR13({ cantidad: 5 }));
  await setDoc(doc(d, 'disponibilidad', 'ar-fj1'), DISP());
  await setDoc(doc(d, 'movimientos', 'mo-fj1'), movDe({ articuloId: 'ar-fj1' }));
  await setDoc(doc(d, 'solicitudes', 'so-fj1'), pedidoNuevo('fjPide', 'profesional', { bodega: 'Riohacha' }));
  await setDoc(doc(d, 'proveedores', 'pv-fj1'), PV('compras'));
  await setDoc(doc(d, 'compras', 'co-fj1'), compra({ estado: 'autorizado', historial: H1 }));
  await setDoc(doc(d, 'informesSemanales', ID_MARG), INF_S(CORREOS.profesional, { estado: 'enviado', enviado: serverTimestamp() }));
  await setDoc(doc(d, 'avisos', 'av-fj1'), avisoNuevo('fjPide'));
});
const fjAdm = await cuenta('fjAdm', 'admin'), fjAdm2 = await cuenta('fjAdm2', 'admin');
const fjJef = await cuenta('fjJef', 'jefe'), fjCol = await cuenta('fjCol', 'colaborador');

await prueba('Fase J (1): Administrador (cuenta propia y de prueba) lee todo lo que lee la Jefe, incluidos proveedores, buzón e informes semanales', async () => {
  for (const db of [fjAdm, prueba_('admin')]) {
    for (const col of ['equipos', 'hojas', 'tareasEq', 'vehiculos', 'novedades', 'entregas', 'tanqueos', 'reservas', 'buzon', 'reuniones', 'necesidades', 'articulos', 'disponibilidad', 'movimientos', 'solicitudes', 'proveedores', 'compras', 'informesSemanales', 'avisos']) {
      const r = await assertSucceeds(getDocs(col === 'avisos' ? query(collection(db, col), where('para', '==', 'jefe')) : collection(db, col)));
      if (r.size < 1) throw new Error('admin no leyó ' + col);
    }
  }
});
await prueba('Fase J (2): Administrador no escribe en ningún módulo (ni equipos, ni novedades, ni compras, ni reuniones, ni avisos), solo marca su leído', async () => {
  await assertFails(setDoc(doc(fjAdm, 'equipos', 'eq-adm1'), EQ11({ serial: 'ADM1' })));
  await assertFails(updateDoc(doc(fjAdm, 'equipos', 'eq-fj1'), { estado: 'baja', bajaPedida: BP(), bajaPor: 'Admin', bajaEn: '2026-12-14', historial: H2 }));
  await assertFails(setDoc(doc(fjAdm, 'novedades', 'no-adm1'), NOV({ vehiculoId: 've-fj1', placa: 'FJJ123', reportaRol: 'admin', conductorCorreo: CORREOS.conductor })));
  await assertFails(updateDoc(doc(fjAdm, 'reservas', 'rs-fj1'), APRUEBA('fjAdm', { vehiculoId: 've-fj1', placa: 'FJJ123', conductorCorreo: CORREOS.conductor })));
  await assertFails(setDoc(doc(fjAdm, 'articulos', 'ar-adm1'), AR13()));
  await assertFails(setDoc(doc(fjAdm, 'solicitudes', 'so-adm1'), pedidoNuevo('fjAdm', 'admin', { pideCorreo: correoCuenta('fjAdm') })));
  await assertFails(setDoc(doc(fjAdm, 'compras', 'co-adm1'), nueva(correoCuenta('fjAdm'), { pideRol: 'admin', pideUid: 'fjAdm' })));
  await assertFails(setDoc(doc(fjAdm, 'reuniones', 're-adm1'), { comunidad: 'No', fecha: '2030-01-01', estado: 'programada', historial: H1 }));
  await assertFails(updateDoc(doc(fjAdm, 'necesidades', 'ne-fj-ref'), { estado: 'autorizado', por: 'Admin', en: '2026-12-14' }));
  await assertFails(deleteDoc(doc(fjAdm, 'buzon', 'bz-fj1')));
  await assertFails(setDoc(doc(fjAdm, 'informesSemanales', '2026-12-02_fjadm-correo-inventado-test'), INF_S(correoCuenta('fjAdm'), { nombre: 'Persona fjAdm' })));
  await assertFails(setDoc(doc(fjAdm, 'avisos', 'av-adm1'), avisoNuevo('fjAdm')));
  await assertSucceeds(updateDoc(doc(fjAdm, 'avisos', 'av-fj1'), { leido: { fjAdm: true } }));
});
await prueba('Fase J (3): Administrador crea invitación y cambia rol de un Colaborador; NO cambia a una Jefe ni a otro Administrador ni a sí mismo', async () => {
  await assertSucceeds(setDoc(doc(fjAdm, 'invitaciones', 'nuevo.temp@correo-inventado.test'), inv({ rol: 'colaborador', permisos: {}, claveTemporal: true, creadaPor: 'fjAdm' })));
  await assertFails(setDoc(doc(fjAdm, 'invitaciones', 'otro.creador@correo-inventado.test'), inv({ rol: 'colaborador', permisos: {}, claveTemporal: true, creadaPor: 'fjAdm2' })));
  await assertFails(setDoc(doc(fjAdm, 'invitaciones', 'mal.bool@correo-inventado.test'), inv({ rol: 'colaborador', permisos: {}, claveTemporal: 'si' })));
  await assertSucceeds(updateDoc(doc(fjAdm, 'usuarios', 'fjCol'), { rol: 'compras', sede: 'Riohacha' }));
  await assertSucceeds(getDoc(doc(fjAdm, 'usuarios', 'fjCol')));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjJef'), { rol: 'colaborador' }));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjJef'), { activo: false }));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjAdm2'), { rol: 'colaborador' }));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjAdm2'), { activo: false }));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjAdm'), { rol: 'jefe' }));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjCol'), { rol: 'admin' }));
  await assertFails(updateDoc(doc(fjAdm, 'usuarios', 'fjCol'), { debeCambiarClave: true }));
  await assertSucceeds(setDoc(doc(fjAdm, 'codigos', 'COL-FJ01-AAAA'), { rol: 'colaborador', activo: true, por: 'Admin', en: '2026-12-14' }));
  await assertSucceeds(deleteDoc(doc(fjAdm, 'codigos', 'COL-FJ01-AAAA')));
  await assertSucceeds(getDocs(collection(fjAdm2, 'usuarios')));
});
await prueba('Fase J (4): Jefe (cuenta propia) no maneja cuentas ni opera (novedades, equipos, bodega, compras, tareas de otros roles)', async () => {
  await assertFails(setDoc(doc(fjJef, 'invitaciones', 'jefe.no@correo-inventado.test'), inv()));
  await assertFails(getDocs(collection(fjJef, 'usuarios')));
  await assertFails(updateDoc(doc(fjJef, 'usuarios', 'fjCol'), { rol: 'asistente' }));
  await assertFails(setDoc(doc(fjJef, 'codigos', 'COL-NO01-AAAA'), { rol: 'colaborador', activo: true, por: 'Jefa', en: '2026-12-14' }));
  await assertFails(setDoc(doc(fjJef, 'novedades', 'no-fj-jef'), NOV({ vehiculoId: 've-fj1', placa: 'FJJ123', reportaRol: 'jefe', conductorCorreo: CORREOS.conductor })));
  await assertFails(updateDoc(doc(fjJef, 'novedades', 'no-fj1'), { costo: 50000, revisada: true, revisadaPor: 'Jefa', revisadaEn: '2026-12-14', nota: 'ok' }));
  await assertFails(setDoc(doc(fjJef, 'equipos', 'eq-fj-jef'), EQ11({ serial: 'NOJEF' })));
  await assertFails(updateDoc(doc(fjJef, 'equipos', 'eq-fj2'), { obs: 'Cambio operativo', historial: H2 }));
  await assertFails(updateDoc(doc(fjJef, 'equipos', 'eq-fj2'), { bajaPedida: BP({ porRol: 'jefe' }), historial: H2 }));
  await assertFails(setDoc(doc(fjJef, 'hojas', 'ac802'), { numero: 802, porRol: 'jefe', sede: 'Bogotá', revision: 'pendiente', devoluciones: [], persona: 'Persona Uno', cedula: '123456', equipos: [{ serial: 'FJ02' }], otros: [], firmaPersona: PNG }));
  await assertFails(setDoc(doc(fjJef, 'tareasEq', 'ta-fj-jef'), { equipoId: 'eq-fj2', serial: 'FJ02', sede: 'Bogotá', tipo: 'backup', estado: 'pendiente', pidioRol: 'jefe' }));
  await assertFails(updateDoc(doc(fjJef, 'tareasEq', 'ta-fj1'), { estado: 'hecha', hechaPor: 'Jefa', hechaEn: '2026-12-14', resultado: 'ok' }));
  await assertFails(setDoc(doc(fjJef, 'articulos', 'ar-fj-jef'), AR13()));
  await assertFails(updateDoc(doc(fjJef, 'solicitudes', 'so-fj1'), { estado: 'entregada', entregadaPor: 'Jefa', fechaEntrega: '2026-12-14', motivo: '' }));
  await assertFails(setDoc(doc(fjJef, 'solicitudes', 'so-fj-ajena'), pedidoNuevo('fjJef', 'profesional', { pideCorreo: correoCuenta('fjJef'), bodega: 'Riohacha' })));
  await assertFails(setDoc(doc(fjJef, 'solicitudes', 'so-fj-entr'), pedidoNuevo('fjJef', 'jefe', { pideCorreo: correoCuenta('fjJef'), estado: 'entregada', bodega: 'Riohacha' })));
  await assertFails(updateDoc(doc(fjJef, 'compras', 'co-fj1'), { estado: 'comprado', proveedor: 'X', valorReal: 50000, fechaCompra: '2026-12-14', factura: '', compradaPorCorreo: correoCuenta('fjJef'), historial: H2 }));
  await assertFails(setDoc(doc(fjJef, 'compras', 'co-fj-sa'), nueva(correoCuenta('fjJef'), { estado: 'sin-autorizar', pideRol: 'jefe', pideUid: 'fjJef' })));
  await assertFails(updateDoc(doc(fjJef, 'reuniones', 're-fj1'), { estado: 'realizada', historial: H2, actaId: 'ne-fj-act' }));
  await assertFails(updateDoc(doc(fjJef, 'necesidades', 'ne-fj-log'), { estado: 'listo', items: [{ t: 'Sillas', ok: true }], por: 'Jefa', en: '2026-12-14' }));
  await assertFails(updateDoc(doc(fjJef, 'necesidades', 'ne-fj-act'), { estado: 'listo', acta: { asistentes: 5 }, por: 'Jefa', en: '2026-12-14' }));
  await assertFails(setDoc(doc(fjJef, 'demo', 'estado'), { version: 99 }));
});
await prueba('Fase J (5): Jefe (cuenta propia) SÍ autoriza/aprueba/revisa lo que le corresponde (baja pedida, acta, reserva, reunión, comida, traslado, informe y pedidos propios)', async () => {
  await assertSucceeds(updateDoc(doc(fjJef, 'equipos', 'eq-fj1'), { estado: 'baja', bajaPedida: BP(), bajaPor: 'Persona Jefe', bajaEn: '2026-12-14', historial: H2 }));
  await assertSucceeds(updateDoc(doc(fjJef, 'equipos', 'eq-fj2'), { sede: 'Guamal', historial: H2 }));
  await assertSucceeds(updateDoc(doc(fjJef, 'hojas', 'ac-fj1'), { revision: 'ok', revisadaPor: 'Persona Jefe', revisadaEn: '2026-12-14', notaRevision: '' }));
  await assertSucceeds(updateDoc(doc(fjJef, 'reservas', 'rs-fj1'), APRUEBA('fjJef', { vehiculoId: 've-fj1', placa: 'FJJ123', conductorCorreo: CORREOS.conductor })));
  await assertSucceeds(updateDoc(doc(fjJef, 'necesidades', 'ne-fj-ref'), { estado: 'autorizado', por: 'Persona Jefe', en: '2026-12-14', motivo: '' }));
  await assertSucceeds(updateDoc(doc(fjJef, 'reuniones', 're-fj1'), { estado: 'reprogramada', fecha: '2030-05-01', historial: H2 }));
  await assertSucceeds(updateDoc(doc(fjJef, 'necesidades', 'ne-fj-log'), { fechaReunion: '2030-05-01' }));
  await assertSucceeds(deleteDoc(doc(fjJef, 'buzon', 'bz-fj1')));
  await assertSucceeds(setDoc(doc(fjJef, 'solicitudes', 'so-fj-prop'), pedidoNuevo('fjJef', 'jefe', { pideCorreo: correoCuenta('fjJef'), bodega: 'Bogotá' })));
  await assertSucceeds(setDoc(doc(fjJef, 'compras', 'co-fj-prop'), nueva(correoCuenta('fjJef'), { pideRol: 'jefe', pideUid: 'fjJef' })));
  const idInfJef = '2026-12-02_fjjef-correo-inventado-test';
  await assertSucceeds(setDoc(doc(fjJef, 'informesSemanales', idInfJef), INF_S(correoCuenta('fjJef'), { nombre: 'Persona fjJef' })));
  await assertSucceeds(updateDoc(doc(fjJef, 'informesSemanales', idInfJef), { hecho: 'Aprobaciones de la semana', actualizado: serverTimestamp() }));
  const fjSop = await cuenta('fjSop', 'soporte');
  await assertSucceeds(updateDoc(doc(fjSop, 'equipos', 'eq-fj2'), { verificadoEn: '2026-12-14', verificadoPor: 'Soporte Real' }));
});
await prueba('Fase J (6): clave temporal en invitación y propio perfil (debeCambiarClave true->false sí, false->true no, ultimoIngreso sí, rol no)', async () => {
  const correoT = 'nuevo.temp@correo-inventado.test';
  // No puede saltarse debeCambiarClave ni falsear creadaPor al reclamar invitación con claveTemporal: true.
  await assertFails(entrarCon('uTemp1', correoT, perfilDe(correoT, { rol: 'colaborador', permisos: {}, debeCambiarClave: false, creadaPor: 'fjAdm' })));
  await assertFails(entrarCon('uTemp1', correoT, perfilDe(correoT, { rol: 'colaborador', permisos: {}, creadaPor: 'fjAdm' })));
  await assertFails(entrarCon('uTemp1', correoT, perfilDe(correoT, { rol: 'colaborador', permisos: {}, debeCambiarClave: true, creadaPor: 'otro' })));
  await assertSucceeds(entrarCon('uTemp1', correoT, perfilDe(correoT, { rol: 'colaborador', permisos: {}, debeCambiarClave: true, creadaPor: 'fjAdm' })));
  const dbT = nuevoCtx('uTemp1', correoT);
  // Puede actualizar su ultimoIngreso con ISO válido (no con texto basura) y apagar debeCambiarClave de true a false.
  await assertSucceeds(updateDoc(doc(dbT, 'usuarios', 'uTemp1'), { ultimoIngreso: '2026-12-14T18:30:00.000Z' }));
  await assertFails(updateDoc(doc(dbT, 'usuarios', 'uTemp1'), { ultimoIngreso: 'hoy' }));
  await assertSucceeds(updateDoc(doc(dbT, 'usuarios', 'uTemp1'), { debeCambiarClave: false }));
  // Nunca al revés (false -> true) ni tocar rol, activo, permisos o el perfil de otra persona.
  await assertFails(updateDoc(doc(dbT, 'usuarios', 'uTemp1'), { debeCambiarClave: true }));
  await assertFails(updateDoc(doc(dbT, 'usuarios', 'uTemp1'), { rol: 'admin' }));
  await assertFails(updateDoc(doc(dbT, 'usuarios', 'uTemp1'), { ultimoIngreso: '2026-12-14T19:00:00.000Z', rol: 'jefe' }));
  await assertFails(updateDoc(doc(dbT, 'usuarios', 'fjCol'), { ultimoIngreso: '2026-12-14T19:00:00.000Z' }));
  // Cuenta pausada no actualiza ni su propio ultimoIngreso ni debeCambiarClave.
  const dbPau = await cuenta('fjPau', 'colaborador', { activo: false, debeCambiarClave: true });
  await assertFails(updateDoc(doc(dbPau, 'usuarios', 'fjPau'), { ultimoIngreso: '2026-12-14T19:00:00.000Z' }));
  await assertFails(updateDoc(doc(dbPau, 'usuarios', 'fjPau'), { debeCambiarClave: false }));
  // La persona sin clave temporal no puede ponerse debeCambiarClave: true.
  await assertFails(updateDoc(doc(fjCol, 'usuarios', 'fjCol'), { debeCambiarClave: true }));
  await assertSucceeds(updateDoc(doc(fjCol, 'usuarios', 'fjCol'), { ultimoIngreso: '2026-12-14T19:05:00.000Z' }));
});

console.log('F1 · Proyectos');
await limpiar();
const fichaF1 = { codigo: 'ABC-01', nombre: 'Campo Norte', coordinadorCorreo: '', coordinadorNombre: '', estado: 'activo', sede: '',
  inicio: '2026-01-01', fin: '2026-12-31', presupuesto: 0, por: 'Jefe', en: H1[0].fecha, historial: H1 };
const refF1 = (db, codigo = fichaF1.codigo) => doc(db, 'proyectos', codigo);
await prueba('F1 · Jefe crea, Administrador edita, Jefe de cuenta propia cierra', async () => {
  await assertSucceeds(setDoc(refF1(prueba_('jefe')), fichaF1));
  await assertSucceeds(updateDoc(refF1(prueba_('admin')), { estado: 'campo', presupuesto: 300000, historial: H2 }));
  await assertSucceeds(updateDoc(refF1(await cuenta('jF1', 'jefe')), { estado: 'cerrado', historial: H3 }));
  await assertSucceeds(setDoc(refF1(await cuenta('aF1', 'admin'), 'XYZ'), { ...fichaF1, codigo: 'XYZ' }));
});
await prueba('F1 · Inventario o Equipos leen, sin acceso no se lee', async () => {
  for (const db of [prueba_('colaborador'), prueba_('gerente'), await cuenta('eF1', 'equipos', { permisos: { inventario: 'no' } })])
    await assertSucceeds(getDocs(collection(db, 'proyectos')));
  for (const db of [anonimo(), await cuenta('nF1', 'colaborador', { permisos: { inventario: 'no', equipos: 'no' } })])
    await assertFails(getDoc(refF1(db)));
});
await prueba('F1 · ni Gerente, ni Compras, ni Bodega pueden crear o editar', async () => {
  for (const db of [prueba_('gerente'), prueba_('compras'), await cuenta('bF1', 'asistente')]) {
    await assertFails(setDoc(refF1(db, 'SUR'), { ...fichaF1, codigo: 'SUR' }));
    await assertFails(updateDoc(refF1(db), { nombre: 'Otro', historial: hist(4) }));
  }
});
await prueba('F1 · sin duplicados, cambio de código, borrado ni reemplazo de historial', async () => {
  const db = prueba_('jefe'), ref = refF1(db);
  await assertFails(setDoc(ref, fichaF1));
  await assertFails(setDoc(refF1(db, 'OTRO'), fichaF1));
  await assertFails(updateDoc(ref, { codigo: 'OTRO', historial: hist(4) }));
  await assertFails(updateDoc(ref, { historial: hist(4).reverse() }));
  await assertFails(updateDoc(ref, { nombre: 'Otro' }));
  await assertFails(deleteDoc(ref));
});
await prueba('F1 · comprueba forma, fechas, presupuesto y tamaños', async () => {
  const db = prueba_('admin');
  for (const cambio of [{ codigo: 'ab' }, { codigo: 'MAL_' }, { nombre: 'X' }, { sede: 'Norte' }, { inicio: '2027-01-01' },
    { fin: '2026-02-30' }, { presupuesto: -1 }, { presupuesto: 2.5 }, { coordinadorCorreo: 'error' }, { cliente: 'x'.repeat(81) },
    { estado: 'otro' }, { historial: [{}] }]) {
    const d = { ...fichaF1, codigo: 'ERR', ...cambio };
    await assertFails(setDoc(refF1(db, d.codigo), d));
  }
});
await prueba('F1 · proyectoId opcional de hasta 40 caracteres, incluso en la siembra', async () => {
  for (const col of ['compras', 'movimientos', 'hojas', 'solicitudes']) {
    const db = prueba_('jefe');
    for (const proyectoId of [42, 'x'.repeat(41)]) await assertFails(setDoc(doc(db, col, 'invalido'), { proyectoId }));
  }
});

console.log('F2 · Coordinación de proyectos');
await limpiar();
const saraF2 = prueba_('coordproyecto'), nicoF2 = comoPrueba('nicoF2', 'coordproyecto.nicolas@example.com');
const comprasF2 = prueba_('compras'), autorizaF2 = prueba_('coordcompras');
const pcnF2 = 'PCN-01', praF2 = 'PRA-02', correoF2 = CORREOS.coordproyecto;
const coF2 = db => doc(db, 'compras', 'co-f2');
const pedidoF2 = proyectoId => nueva('coordproyecto', { pideRol: 'coordproyecto', proyectoId });
const cotF2 = (valor, n) => ({ estado: 'por-proyecto', lineas: [{ que: 'Botas', cantidad: 2, valor }], valorAprox: valor,
  proveedorSug: 'Calzado del Norte', cotizaciones: [], historial: hist(n), confirmaCorreo: '', fechaConfirmacion: '', totalConfirmado: 0,
  autoriza: '', autorizaCorreo: '', autorizaJefe: '', motivoDevolucion: '' });
const firmaF2 = { estado: 'pedido', historial: H2, confirmaCorreo: correoF2, fechaConfirmacion: H2[1].fecha, totalConfirmado: 100000 };
const decisionF2 = { estado: 'autorizado', autorizaCorreo: CORREOS.coordcompras, autoriza: 'Mauricio', historial: H1 };
await sembrar(async db => {
  for (const [codigo, coordinadorCorreo] of [[pcnF2, correoF2], [praF2, 'coordproyecto.nicolas@example.com']]) {
    await setDoc(refF1(db, codigo), { ...fichaF1, codigo, coordinadorCorreo, coordinadorNombre: 'Coordinador' });
    for (const col of ['compras', 'solicitudes', 'movimientos']) await setDoc(doc(db, col, codigo), { proyectoId: codigo });
  }
  await setDoc(doc(db, 'existenciasProyecto', 'ar-f2'), { cantidad: 5 });
});
await prueba('F2 · consultas reales por proyecto, nunca el catálogo completo ni los costos', async () => {
  await assertSucceeds(getDocs(query(collection(saraF2, 'proyectos'), where('coordinadorCorreo', '==', correoF2))));
  for (const col of ['compras', 'solicitudes', 'movimientos', 'proyectos']) {
    await assertSucceeds(getDoc(doc(saraF2, col, pcnF2)));
    await assertFails(getDoc(doc(saraF2, col, praF2)));
    await assertFails(getDocs(collection(saraF2, col)));
    if (col !== 'proyectos') await assertSucceeds(getDocs(query(collection(saraF2, col), where('proyectoId', '==', pcnF2))));
  }
  await assertSucceeds(getDocs(collection(saraF2, 'existenciasProyecto')));
  await assertFails(getDocs(collection(saraF2, 'articulos')));
  await assertFails(getDocs(collection(prueba_('colaborador'), 'existenciasProyecto')));
});
await prueba('F2 · material y compras requieren proyecto propio y no nacen firmadas', async () => {
  const sol = { pideRol: 'coordproyecto', estado: 'pendiente', bodega: 'Bogotá' };
  for (const proyectoId of ['', praF2]) {
    await assertFails(setDoc(coF2(saraF2), pedidoF2(proyectoId)));
    await assertFails(setDoc(doc(saraF2, 'solicitudes', 's-f2'), { ...sol, proyectoId }));
  }
  await assertFails(setDoc(coF2(saraF2), { ...pedidoF2(pcnF2), ...firmaF2 }));
  await assertSucceeds(setDoc(doc(saraF2, 'solicitudes', 's-f2'), { ...sol, proyectoId: pcnF2 }));
  await assertSucceeds(setDoc(coF2(saraF2), pedidoF2(pcnF2)));
});
await prueba('F2 · Compras y Coordinador de compras no pueden saltarse el proyecto', async () => {
  await assertFails(updateDoc(coF2(comprasF2), { ...decisionF2, autorizaCorreo: CORREOS.compras }));
  await assertFails(updateDoc(coF2(autorizaF2), decisionF2));
  await assertFails(updateDoc(coF2(saraF2), cotF2(100000, 1)));
  await assertFails(updateDoc(coF2(comprasF2), { ...cotF2(100000, 1), valorAprox: 120000 }));
  await assertSucceeds(updateDoc(coF2(comprasF2), cotF2(100000, 1)));
  await assertFails(updateDoc(coF2(autorizaF2), { ...decisionF2, historial: H2 }));
});
await prueba('F2 · solo Sara confirma su propio pedido, con correo y total correctos', async () => {
  await assertFails(updateDoc(coF2(nicoF2), { ...firmaF2, confirmaCorreo: 'coordproyecto.nicolas@example.com' }));
  await assertFails(updateDoc(coF2(saraF2), { ...firmaF2, totalConfirmado: 5 }));
  await assertSucceeds(updateDoc(coF2(saraF2), firmaF2));
  const otroGerente = comoPrueba('uid-ger-2', 'gerente.santiago.valencia@example.com');
  await assertFails(updateDoc(coF2(otroGerente), { ...decisionF2, historial: H3, autorizaCorreo: 'gerente.santiago.valencia@example.com' }));
  await assertSucceeds(updateDoc(coF2(autorizaF2), { ...decisionF2, historial: H3 }));
});
await prueba('F2 · el Gerente general decide una compra de proyecto, pero solo después de la confirmación', async () => {
  const ref = db => doc(db, 'compras', 'co-f2g'), ger = prueba_('gerente');
  await assertSucceeds(setDoc(ref(saraF2), pedidoF2(pcnF2)));
  await assertSucceeds(updateDoc(ref(comprasF2), cotF2(100000, 1)));
  const decideGer = { estado: 'autorizado', autorizaCorreo: CORREOS.gerente, autoriza: 'Oscar Muñoz' };
  await assertFails(updateDoc(ref(ger), { ...decideGer, historial: H2 }));          // todavía «Por confirmar del proyecto»
  await assertSucceeds(updateDoc(ref(saraF2), firmaF2));
  await assertSucceeds(updateDoc(ref(ger), { ...decideGer, historial: H3 }));
});
await prueba('F2 · lo que pide el Gerente general en un proyecto queda autorizado cuando el coordinador confirma', async () => {
  const ref = db => doc(db, 'compras', 'co-f2gg'), ger = prueba_('gerente'), otroGerente = comoPrueba('uid-ger-3', 'gerente.santiago.valencia@example.com');
  const pedidoGer = (quien, extra) => nueva(quien, { pideRol: 'gerente', pide: 'Oscar Muñoz', proyectoId: pcnF2, pideGeneral: true, ...extra });
  await assertFails(setDoc(doc(otroGerente, 'compras', 'co-f2gx'), pedidoGer('gerente.santiago.valencia@example.com', { pide: 'Santiago Valencia' })));   // solo el general
  await assertFails(setDoc(doc(ger, 'compras', 'co-f2gy'), pedidoGer('gerente', { proyectoId: '' })));                                              // y solo en un proyecto con coordinador
  await assertSucceeds(setDoc(ref(ger), pedidoGer('gerente')));
  await assertSucceeds(updateDoc(ref(comprasF2), cotF2(100000, 1)));
  const confirma = { historial: H2, confirmaCorreo: correoF2, fechaConfirmacion: H2[1].fecha, totalConfirmado: 100000 };
  await assertFails(updateDoc(ref(saraF2), { ...confirma, estado: 'pedido' }));                                                                // debe quedar autorizada
  await assertFails(updateDoc(ref(saraF2), { ...confirma, estado: 'autorizado', autoriza: 'Sara', autorizaCorreo: correoF2 }));                  // a nombre de quien pidió
  await assertSucceeds(updateDoc(ref(saraF2), { ...confirma, estado: 'autorizado', autoriza: 'Oscar Muñoz', autorizaCorreo: CORREOS.gerente }));
});
await prueba('Alza de un peso exige nueva autorización, bajar o mantener conserva la firma', async () => {
  const ref = doc(comprasF2, 'compras', 'co-precio');
  await sembrar(db => setDoc(doc(db,'compras','co-precio'), compra({ proyectoId: pcnF2, ...cotF2(100000,1), ...firmaF2, ...decisionF2 })));
  const precio = (valor, n) => ({ lineas: [{ que: 'Botas', cantidad: 2, valor }], valorAprox: valor, historial: hist(n) });
  await assertSucceeds(updateDoc(ref, precio(100000,2)));
  await assertSucceeds(updateDoc(ref, precio(99999,3)));
  await assertFails(updateDoc(ref, precio(100000,4)));
  const volver = { estado: 'pedido', autoriza: '', autorizaCorreo: '', autorizaJefe: '' };
  await assertFails(updateDoc(ref, { ...precio(110001,4), ...volver }));
  await assertSucceeds(updateDoc(ref, { ...precio(100000,4), ...volver }));
});
await prueba('F2 · cambiar artículo o subir más de 10 % exige otra confirmación, y devolver exige motivo', async () => {
  const cambio = { lineas: [{ que: 'Botas', cantidad: 2, valor: 110001 }], valorAprox: 110001, historial: hist(4) };
  await assertFails(updateDoc(coF2(comprasF2), cambio));
  await assertFails(updateDoc(coF2(comprasF2), { historial: hist(4), lineas: [{ que: 'Otro', cantidad: 2, valor: 100000 }] }));
  await assertSucceeds(updateDoc(coF2(comprasF2), cotF2(110001, 4)));
  const vuelta = { estado: 'pedido', historial: hist(5), motivoDevolucion: 'Revisar precio' };
  await assertFails(updateDoc(coF2(nicoF2), vuelta));
  await assertFails(updateDoc(coF2(saraF2), { ...vuelta, motivoDevolucion: '' }));
  await assertSucceeds(updateDoc(coF2(saraF2), vuelta));
  await assertFails(updateDoc(coF2(autorizaF2), { ...decisionF2, historial: hist(6) }));
});
await prueba('F2 · campana personal y proyecto opcional de Reuniones', async () => {
  const aviso = avisoNuevo('uid-compras', { paraCorreo: correoF2 });
  delete aviso.para;
  await assertSucceeds(setDoc(doc(comprasF2, 'avisos', 'a-f2'), aviso));
  await assertSucceeds(getDocs(query(collection(saraF2, 'avisos'), where('paraCorreo', '==', correoF2))));
  for (const db of [nicoF2, prueba_('admin')]) await assertFails(getDoc(doc(db, 'avisos', 'a-f2')));
  const ref = doc(prueba_('jefe'), 'reuniones', 'r-f2');
  await assertSucceeds(setDoc(ref, { proyectoId: pcnF2 }));
  await assertFails(updateDoc(ref, { proyectoId: 'x'.repeat(41) }));
});
await prueba('F2 · ni la Jefe de prueba puede guardar o retirar solo una mitad de las existencias', async () => {
  const jefe = prueba_('jefe'), id = 'ar-demo-f2', art = doc(jefe, 'articulos', id), copia = doc(jefe, 'existenciasProyecto', id);
  const datos = { nombre: 'Casco', categoria: 'EPP', unidad: 'unidades', cantidad: 2, bodega: 'Riohacha' };
  await assertFails(setDoc(art, datos));
  await assertFails(setDoc(copia, existenciaDe(datos)));
  await assertSucceeds(crearArticulo(jefe, id, datos));
  await assertFails(updateDoc(art, { cantidad: 3 }));
  await assertFails(updateDoc(copia, { costo: 5000 }));
  await assertFails(updateDoc(copia, { nombre: 'Otro' }));
  await assertFails(deleteDoc(copia));
  await assertFails(deleteDoc(art));
  await assertSucceeds(lote(jefe, b => { b.delete(art); b.delete(copia); }));
});


await prueba('F3 acepta 100 líneas y rechaza 101 en compras, material y kits', async () => {
  const db = prueba_('asistente'), jefe = prueba_('jefe');
  const ls = Array.from({ length: 100 }, (_, i) => ({ articuloId: 'a' + i, articulo: 'Material ' + i, unidad: 'unidades', cantidad: 1 }));
  const ents = ls.map(() => ({ entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' }));
  const compra = nueva('asistente', { pideRol: 'asistente', valorAprox: 100, lineas: Array.from({ length: 100 }, () => linea(1)) });
  await assertSucceeds(setDoc(doc(db, 'compras', 'f3-compra'), compra));
  await assertFails(setDoc(doc(db, 'compras', 'f3-compra-101'), { ...compra, lineas: [...compra.lineas, linea(1)] }));
  const uid = 'f3Pide', d = await cuenta(uid, 'profesional');
  const sol = { ...pedidoNuevo(uid, 'profesional', { bodega: 'Riohacha' }), proyectoId: '', pide: 'Persona',
    paraQue: 'Prueba de material', fecha: '2026-12-16T10:00:00.000Z', pideCorreo: correoCuenta(uid), clienteId: uid + '_so-f3', lineas: ls, entregas: ents };
  await assertSucceeds(getDoc(doc(d, 'solicitudes', sol.clienteId)));
  await assertSucceeds(setDoc(doc(d, 'solicitudes', sol.clienteId), sol));
  await assertFails(setDoc(doc(d, 'solicitudes', uid + '_so-extra'), { ...sol, clienteId: uid + '_so-extra', lineas: [...ls, ls[0]], entregas: [...ents, ents[0]] }));
  const avance = { estado: 'parcial', avance: 1, entregadaPor: 'Bodega', fechaEntrega: '2026-12-16T10:02:00.000Z',
    entregas: [{ entregado: 1, estado: 'entregada', motivo: '', bodegaSurte: 'Riohacha' }, ...ents.slice(1)] };
  await assertFails(updateDoc(doc(d, 'solicitudes', sol.clienteId), avance));
  await assertSucceeds(updateDoc(doc(db, 'solicitudes', sol.clienteId), avance));
  await assertFails(updateDoc(doc(db, 'solicitudes', sol.clienteId), avance));
  await assertSucceeds(updateDoc(doc(jefe, 'solicitudes', sol.clienteId), { ...avance, avance: 2 }));
  const kit = { nombre: 'Kit de prueba', descripcion: '', activo: true, por: CORREOS.jefe, en: '2026-12-16T10:00:00.000Z',
    lineas: ls.map(l => ({ articuloId: l.articuloId, cantidad: 1 })) };
  await assertSucceeds(setDoc(doc(jefe, 'kits', 'f3-kit'), kit));
  await assertFails(setDoc(doc(jefe, 'kits', 'f3-kit-extra'), { ...kit, lineas: [...kit.lineas, kit.lineas[0]] }));
  await assertFails(updateDoc(doc(d, 'kits', 'f3-kit'), { activo: false }));
  await assertSucceeds(updateDoc(doc(db, 'kits', 'f3-kit'), { activo: false }));
  const admin = await cuenta('f3Adm', 'admin');
  await assertSucceeds(updateDoc(doc(admin, 'kits', 'f3-kit'), { activo: true }));
});


await prueba('F3 guarda tres salidas de Bodega o dos de la Jefe junto al avance y correo del pedido', async () => {
  const jefe = await cuenta('f3Jefe', 'jefe'), bodega = await cuenta('f3Bodega', 'asistente');
  for (const [db, rol, n] of [[bodega, 'asistente', 3], [jefe, 'jefe', 2]]) {
    const id = 'so-f3-lote-' + rol, articulo = { nombre: 'Botas', bodega: 'Riohacha', unidad: 'pares', categoria: 'EPP', cantidad: 2, costo: 1000 };
    const lineas = Array.from({ length: n }, (_, i) => ({ articuloId: id + '-a' + i, articulo: articulo.nombre, unidad: articulo.unidad, cantidad: 1 }));
    const entregas = lineas.map(() => ({ entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' }));
    await sembrar(async admin => {
      await setDoc(doc(admin, 'solicitudes', id), { estado: 'pendiente', bodega: 'Riohacha', lineas, entregas });
      for (const l of lineas) await crearArticulo(admin, l.articuloId, articulo);
    });
    const movimientos = b => lineas.forEach((l, i) => {
      const mov = 'mo-' + id + '-' + i, a = { ...articulo, cantidad: 1 };
      b.update(doc(db, 'articulos', l.articuloId), { cantidad: 1, ultimoMov: mov });
      b.set(doc(db, 'movimientos', mov), movDe({ articuloId: l.articuloId, tipo: 'salida', motivo: 'entrega',
        cantidad: 1, saldo: 1, solicitudId: id, lineaSolicitud: i, porRol: rol }));
      const { cantidad, ...vista } = existenciaDe(a);
      b.set(doc(db, 'disponibilidad', l.articuloId), { ...vista, hay: cantidad > 0 });
      ponerExistencia(b, db, l.articuloId, a);
    });
    const guardar = () => lote(db, b => {
      movimientos(b);
      b.update(doc(db, 'solicitudes', id), { avance: 1, estado: 'entregada', entregadaPor: 'Bodega',
        fechaEntrega: '2026-12-16T10:00:00.000Z',
        entregas: lineas.map(() => ({ entregado: 1, estado: 'entregada', motivo: '', bodegaSurte: 'Riohacha' })) });
      b.set(doc(db, 'correos', 'cr-' + id), {
        tipo: 'pedido-entregado', paraCorreo: CORREOS.colaborador, asunto: 'Pedido entregado', resumen: 'Material entregado.',
        filas: [], total: 0, proyecto: '', enlace: '#/inventario/pedidos/' + id, estado: 'pendiente', en: H1[0].fecha, por: 'Bodega'
      });
    });
    try { await assertSucceeds(guardar()); } catch (e) { throw new Error(rol + ': ' + e.message, { cause: e }); }
    await assertFails(guardar());
  }
});

// Hallazgo 3 de la revisión del 17-dic-2026: las líneas del pedido quedan fijas y las entregas van en la lista paralela «entregas».
await prueba('F3 · líneas fijas del pedido (#3): Bodega no cambia lineas, sí entrega, y pedidos viejos siguen funcionando', async () => {
  const uidPide = 'h3Pide', pide = await cuenta(uidPide, 'profesional');
  const bod = await cuenta('h3Bod', 'asistente'), jefe = await cuenta('h3Jefe', 'jefe');
  const art0 = { nombre: 'Botas', bodega: 'Riohacha', unidad: 'pares', categoria: 'EPP', cantidad: 5, costo: 1000 };
  const art1 = { nombre: 'Cascos', bodega: 'Riohacha', unidad: 'unidades', categoria: 'EPP', cantidad: 5, costo: 2000 };
  await sembrar(async admin => {
    await crearArticulo(admin, 'h3-a0', art0);
    await crearArticulo(admin, 'h3-a1', art1);
  });
  const ls = [
    { articuloId: 'h3-a0', articulo: 'Botas', unidad: 'pares', cantidad: 2 },
    { articuloId: 'h3-a1', articulo: 'Cascos', unidad: 'unidades', cantidad: 3 }
  ];
  const ents0 = [
    { entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' },
    { entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' }
  ];
  const baseSol = (id, extra = {}) => ({
    ...pedidoNuevo(uidPide, 'profesional', { bodega: 'Riohacha' }),
    proyectoId: '', pide: 'Persona', paraQue: 'Prueba hallazgo 3',
    fecha: '2026-12-17T10:00:00.000Z', pideCorreo: correoCuenta(uidPide), clienteId: id, lineas: ls, ...extra
  });
  // Crear sin entregas o con tamaño distinto debe fallar.
  await assertFails(setDoc(doc(pide, 'solicitudes', uidPide + '_so-sinent'), baseSol(uidPide + '_so-sinent')));
  await assertFails(setDoc(doc(pide, 'solicitudes', uidPide + '_so-malent'), baseSol(uidPide + '_so-malent', { entregas: [ents0[0]] })));
  // Crear con lineas + entregas del mismo tamaño pasa.
  const idNuevo = uidPide + '_so-h3ok';
  await assertSucceeds(setDoc(doc(pide, 'solicitudes', idNuevo), baseSol(idNuevo, { entregas: ents0 })));

  // Ataques de Bodega sobre pedido nuevo: no puede alterar lineas ni quitar/redimensionar entregas.
  const meta = { estado: 'parcial', avance: 1, entregadaPor: 'Bodega', fechaEntrega: '2026-12-17T10:05:00.000Z' };
  const ents1 = [{ entregado: 1, estado: 'parcial', motivo: '', bodegaSurte: 'Riohacha' }, ents0[1]];
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: ents1, lineas: [{ ...ls[0], cantidad: 99 }, ls[1]] }));
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: ents1, lineas: [{ ...ls[0], articuloId: 'h3-a1' }, ls[1]] }));
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: ents1, lineas: [ls[1], ls[0]] }));
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: ents1, lineas: [ls[0], ls[0]] }));
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: deleteField() }));
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: [ents1[0]] }));
  await assertFails(updateDoc(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: [...ents1, ents0[1]] }));

  // Entrega válida de Bodega con movimiento de salida en línea 0.
  await assertSucceeds(lote(bod, b => {
    const a = { ...art0, cantidad: 4 };
    b.update(doc(bod, 'articulos', 'h3-a0'), { cantidad: 4, ultimoMov: 'mo-h3-0' });
    b.set(doc(bod, 'movimientos', 'mo-h3-0'), movDe({ articuloId: 'h3-a0', tipo: 'salida', motivo: 'entrega', cantidad: 1, saldo: 4, solicitudId: idNuevo, lineaSolicitud: 0, porRol: 'asistente' }));
    const { cantidad, ...v } = existenciaDe(a);
    b.set(doc(bod, 'disponibilidad', 'h3-a0'), { ...v, hay: cantidad > 0 });
    ponerExistencia(b, bod, 'h3-a0', a);
    b.update(doc(bod, 'solicitudes', idNuevo), { ...meta, entregas: ents1 });
  }));

  // La Jefe intenta sacar 1 de h3-a1 sin sumar entregas[1].entregado -> debe fallar (entregaAsentada).
  await assertFails(lote(jefe, b => {
    const a = { ...art1, cantidad: 4 };
    b.update(doc(jefe, 'articulos', 'h3-a1'), { cantidad: 4, ultimoMov: 'mo-h3-mal' });
    b.set(doc(jefe, 'movimientos', 'mo-h3-mal'), movDe({ articuloId: 'h3-a1', tipo: 'salida', motivo: 'entrega', cantidad: 1, saldo: 4, solicitudId: idNuevo, lineaSolicitud: 1, porRol: 'jefe' }));
    const { cantidad, ...v } = existenciaDe(a);
    b.set(doc(jefe, 'disponibilidad', 'h3-a1'), { ...v, hay: cantidad > 0 });
    ponerExistencia(b, jefe, 'h3-a1', a);
    b.update(doc(jefe, 'solicitudes', idNuevo), { ...meta, avance: 2, entregas: ents1 });
  }));

  // La Jefe entrega 1 de h3-a1 sumando entregas[1].entregado -> pasa.
  const ents2 = [ents1[0], { entregado: 1, estado: 'parcial', motivo: '', bodegaSurte: 'Riohacha' }];
  await assertSucceeds(lote(jefe, b => {
    const a = { ...art1, cantidad: 4 };
    b.update(doc(jefe, 'articulos', 'h3-a1'), { cantidad: 4, ultimoMov: 'mo-h3-1' });
    b.set(doc(jefe, 'movimientos', 'mo-h3-1'), movDe({ articuloId: 'h3-a1', tipo: 'salida', motivo: 'entrega', cantidad: 1, saldo: 4, solicitudId: idNuevo, lineaSolicitud: 1, porRol: 'jefe' }));
    const { cantidad, ...v } = existenciaDe(a);
    b.set(doc(jefe, 'disponibilidad', 'h3-a1'), { ...v, hay: cantidad > 0 });
    ponerExistencia(b, jefe, 'h3-a1', a);
    b.update(doc(jefe, 'solicitudes', idNuevo), { ...meta, avance: 2, entregas: ents2 });
  }));

  // Compatibilidad: pedido viejo (con lineas y SIN entregas) sigue funcionando con Bodega y Jefe.
  const idViejo = 'so-h3-viejo';
  const lsViejas = [
    { articuloId: 'h3-a0', articulo: 'Botas', unidad: 'pares', cantidad: 2, entregado: 0, estado: 'pendiente' },
    { articuloId: 'h3-a1', articulo: 'Cascos', unidad: 'unidades', cantidad: 3, entregado: 0, estado: 'pendiente' }
  ];
  await sembrar(async admin => {
    await setDoc(doc(admin, 'solicitudes', idViejo), { estado: 'pendiente', bodega: 'Riohacha', lineas: lsViejas });
  });
  const lsViejas1 = [{ ...lsViejas[0], entregado: 1, estado: 'parcial' }, lsViejas[1]];
  await assertSucceeds(updateDoc(doc(bod, 'solicitudes', idViejo), { ...meta, lineas: lsViejas1 }));
  const lsViejas2 = [lsViejas1[0], { ...lsViejas[1], entregado: 1, estado: 'parcial' }];
  await assertSucceeds(lote(jefe, b => {
    const a = { ...art1, cantidad: 3 };
    b.update(doc(jefe, 'articulos', 'h3-a1'), { cantidad: 3, ultimoMov: 'mo-h3-v1' });
    b.set(doc(jefe, 'movimientos', 'mo-h3-v1'), movDe({ articuloId: 'h3-a1', tipo: 'salida', motivo: 'entrega', cantidad: 1, saldo: 3, solicitudId: idViejo, lineaSolicitud: 1, porRol: 'jefe' }));
    const { cantidad, ...v } = existenciaDe(a);
    b.set(doc(jefe, 'disponibilidad', 'h3-a1'), { ...v, hay: cantidad > 0 });
    ponerExistencia(b, jefe, 'h3-a1', a);
    b.update(doc(jefe, 'solicitudes', idViejo), { ...meta, avance: 2, lineas: lsViejas2 });
  }));
});

// Hallazgo 4 de la revisión del 17-dic-2026: una compra de varias líneas no se cierra como «recibida» con la recepción vacía o incompleta.
await prueba('F3 · una compra de 2 o más líneas solo pasa a «recibido» con su lista de recepción completa', async () => {
  const bod = await cuenta('recBod', 'asistente');
  const ls = n => Array.from({ length: n }, (_, i) => ({ que: 'Algo ' + i, cantidad: 1, valor: 100 }));
  const rec = n => Array.from({ length: n }, (_, i) => ({ i, cantidad: 1, bodega: 'Riohacha' }));
  await sembrar(async d => { for (const [id, n] of [['rec-3', 3], ['rec-1', 1], ['rec-100', 100]])
    await setDoc(doc(d, 'compras', id), compra({ estado: 'comprado', compradaPorCorreo: 'otra@correo-inventado.test', proveedor: 'X', valorReal: 100, historial: H2, lineas: ls(n) })); });
  const cierra = (id, extra = {}) => updateDoc(doc(bod, 'compras', id), { estado: 'recibido', entregadoA: '', historial: H3, ...extra });
  await assertFails(cierra('rec-3'));                              // sin lista
  await assertFails(cierra('rec-3', { recepcion: [] }));           // lista vacía
  await assertFails(cierra('rec-3', { recepcion: rec(2) }));       // faltan líneas
  await assertFails(cierra('rec-3', { recepcion: rec(4) }));       // sobran líneas
  await assertSucceeds(cierra('rec-3', { recepcion: rec(3) }));    // una por línea
  await assertSucceeds(cierra('rec-1'));                           // una sola línea: no lleva lista
  await assertFails(cierra('rec-100', { recepcion: rec(99) }));
  await assertSucceeds(cierra('rec-100', { recepcion: rec(100) }));
});

console.log('F4 · Automatizaciones (robot, cola correos, alertas y estado)');
await limpiar();
const UID_ROBOT_AUTO = 'uid-robot-auto-f4';
const robotAuto = (uid = UID_ROBOT_AUTO, email = 'robot.automatizaciones@example.com', prov = 'password') =>
  env.authenticatedContext(uid, { email, email_verified: true, firebase: { sign_in_provider: prov } }).firestore();
const coCorreo = tipo => tipo === 'compra-por-autorizar' ? 'co-f4-1' : 'co-f4-' + tipo;
const correoDoc = (o = {}) => Object.assign({
  tipo: 'compra-por-autorizar',
  paraCorreo: 'rol:coordcompras',
  asunto: 'Compra por autorizar · Botas',
  resumen: 'Andrés pide comprar 2 pares de botas.',
  filas: [{ articulo: 'Botas', cantidad: '2 pares', valor: 120000 }],
  total: 120000,
  proyecto: 'PCN-01 · Campo Norte',
  enlace: '#/inventario/compras/' + coCorreo(o.tipo || 'compra-por-autorizar'),
  estado: 'pendiente',
  en: '2026-12-16T15:00:00.000Z',
  por: 'Andrés Beltrán'
}, o);
const alertaDoc = (o = {}) => Object.assign({
  tipo: 'presupuesto',
  proyectoId: 'PCN-01',
  umbral: 80,
  pct: 85.2,
  gasto: 852000,
  presupuesto: 1000000,
  en: '2026-12-16T13:00:00.000Z',
  avisados: ['jefe.carolina.castillo@example.com']
}, o);
const estadoAutoDoc = (o = {}) => Object.assign({
  correosPendientes: 1,
  correosEnviadosHoy: 4,
  correosError: 0,
  fechaHoy: '2026-12-16',
  corridas: { enviarCorreos: { en: '2026-12-16T15:05:00.000Z', estado: 'ok', detalle: '4 enviados' } },
  ultimoError: '',
  actualizadoEn: '2026-12-16T15:05:00.000Z'
}, o);
await sembrar(async d => {
  await setDoc(doc(d, 'ajustes', 'automatizaciones'), { uid: UID_ROBOT_AUTO });
  await setDoc(doc(d, 'correos', 'cr-f4-1'), correoDoc());
  await setDoc(doc(d, 'alertas', 'presupuesto_PCN-01_80'), alertaDoc());
  await setDoc(doc(d, 'estado', 'automatizaciones'), estadoAutoDoc());
  await setDoc(doc(d, 'proyectos', 'PCN-01'), { ...fichaF1, codigo: 'PCN-01' });
  await setDoc(doc(d, 'usuarios', 'u-f4-1'), { nombre: 'Persona F4', correo: 'u-f4-1@correo-inventado.test', rol: 'colaborador', codigo: 'X', activo: true, en: '2026-12-16' });
});

await prueba('T10 · robot limitado a fotos completas y referencias válidas, sin excepción para la Jefe', async () => {
  const { limit } = await import('firebase/firestore');
  const robot = robotAuto(), jp = prueba_('jefe');
  const placa = 'ABC 123', id = 't10';
  const ref = (tipo, lado = 'foto-1') => ({ archivada: true, ruta: 'Control/Vehiculos/ABC 123/2026-01-01_' + tipo + '_t10/' + lado + '.jpg',
    enlace: 'https://demo.sharepoint.com/' + lado + '.jpg', bytes: 6, archivadaEn: '2026-12-18T07:00:00.000Z' });
  await sembrar(async db => {
    for (const col of ['novedades', 'tanqueos']) await setDoc(doc(db, col, id), { placa, foto: JPG });
    await setDoc(doc(db, 'entregas', id), { placa, tipo: 'salida', fotos: FT14 });
  });
  await assertSucceeds(getDocs(query(collection(robot, 'entregas'), limit(8))));
  await assertFails(getDocs(collection(robot, 'entregas')));
  await assertFails(getDocs(query(collection(robotAuto('impostor'), 'entregas'), limit(8))));
  for (const [col, tipo] of [['novedades','novedad'], ['tanqueos','tanqueo']]) {
    const d = doc(robot, col, id), foto = ref(tipo);
    await assertFails(setDoc(doc(jp, col, 'falsa'), { placa, foto }));
    await assertFails(updateDoc(doc(jp, col, id), { foto }));
    await assertFails(updateDoc(d, { foto, km: 1 }));
    for (const mala of ['', null, JPG + 'A', { ...foto, archivada: false }, { ...foto, ruta: '../otra.jpg' },
      { ...foto, enlace: 'https://demo.sharepoint.com.ejemplo.org/x' }, { ...foto, bytes: 0 }, { ...foto, extra: true }]) {
      await assertFails(updateDoc(d, { foto: mala }));
    }
    await assertSucceeds(updateDoc(d, { foto }));
    await assertFails(updateDoc(d, { foto: JPG }));
    await assertFails(updateDoc(d, { foto: { ...foto, bytes: 7 } }));
    await assertFails(deleteDoc(d));
  }
  const d = doc(robot, 'entregas', id);
  const fotos = Object.fromEntries(Object.keys(FT14).map(k => [k, ref('salida', k)]));
  await assertFails(setDoc(doc(jp, 'entregas', 'falsa'), { placa, fotos }));
  await assertFails(updateDoc(doc(jp, 'entregas', id), { fotos }));
  await assertFails(updateDoc(d, { fotos: { ...fotos, frente: JPG } }));
  await assertFails(updateDoc(d, { fotos: { ...fotos, frente: fotos.atras } }));
  await assertFails(updateDoc(d, { fotos: {} }));
  await assertFails(updateDoc(d, { fotos, placa: 'Otra' }));
  await assertSucceeds(updateDoc(d, { fotos }));
  await assertFails(updateDoc(d, { fotos: FT14 }));
});

await prueba('F4 · el robot con UID correcto lee y marca correos; con otro UID y el mismo correo, no', async () => {
  const rOk = robotAuto(), rOtroUid = robotAuto('otro-uid-impostor'), rOtroProv = robotAuto(UID_ROBOT_AUTO, 'robot.automatizaciones@example.com', 'google.com');
  await assertSucceeds(getDocs(collection(rOk, 'correos')));
  await assertSucceeds(updateDoc(doc(rOk, 'correos', 'cr-f4-1'), { estado: 'enviado', enviadoEn: '2026-12-16T15:05:00.000Z', intentos: 1, error: '', ultimoIntento: '2026-12-16T15:05:00.000Z' }));
  await assertFails(updateDoc(doc(rOk, 'correos', 'cr-f4-1'), { asunto: 'Cambiado' }));
  await assertFails(deleteDoc(doc(rOk, 'correos', 'cr-f4-1')));
  await assertFails(getDoc(doc(rOtroUid, 'correos', 'cr-f4-1')));
  await assertFails(getDocs(collection(rOtroUid, 'correos')));
  await assertFails(updateDoc(doc(rOtroUid, 'correos', 'cr-f4-1'), { estado: 'enviado', intentos: 1 }));
  await assertFails(getDoc(doc(rOtroProv, 'correos', 'cr-f4-1')));
});

await prueba('F4 · nadie más lee, actualiza ni borra la cola correos', async () => {
  const adm = await cuenta('f4Adm', 'admin'), jef = await cuenta('f4Jef', 'jefe'), ger = prueba_('gerente'), com = prueba_('compras'), bod = prueba_('asistente'), col = prueba_('colaborador');
  for (const db of [adm, jef, prueba_('jefe'), prueba_('admin'), ger, com, bod, col, anonimo()]) {
    await assertFails(getDoc(doc(db, 'correos', 'cr-f4-1')));
    await assertFails(getDocs(collection(db, 'correos')));
    await assertFails(updateDoc(doc(db, 'correos', 'cr-f4-1'), { estado: 'enviado' }));
    await assertFails(deleteDoc(doc(db, 'correos', 'cr-f4-1')));
  }
});

await prueba('F4 · cada rol solo crea los tipos de correo que le tocan y respeta forma/tamaños', async () => {
  const com = prueba_('compras'), bod = prueba_('asistente'), bodCom = await cuenta('f4BodCom', 'asistente', { extras: ['compra'] });
  const cProy = prueba_('coordproyecto'), cCom = prueba_('coordcompras'), gerGen = prueba_('gerente');
  const otroGer = comoPrueba('f4OtroGer', 'gerente.santiago.valencia@example.com');
  const jef = await cuenta('f4Jef2', 'jefe'), col = prueba_('colaborador'), adm = await cuenta('f4Adm2', 'admin');
  await sembrar(async d => {
    const base = { proyecto: correoDoc().proyecto, valorAprox: correoDoc().total };
    for (const [tipo, estado] of [
      ['compra-por-confirmar', 'por-proyecto'], ['compra-por-autorizar', 'pedido'],
      ['compra-por-gerente', 'por-gerente'], ['compra-devuelta', 'pedido'], ['compra-rechazada', 'rechazado']
    ]) await setDoc(doc(d, 'compras', coCorreo(tipo)), { ...base, estado, motivoDevolucion: tipo === 'compra-devuelta' ? 'Revisar precio' : '' });
    await setDoc(doc(d, 'solicitudes', 'so-f4-1'), { proyecto: base.proyecto, estado: 'entregada' });
    await setDoc(doc(d, 'solicitudes', 'so-f4-2'), { proyecto: base.proyecto, estado: 'rechazada' });
  });

  // compra-por-confirmar: Compras y Bodega con extra compra SÍ; otros NO.
  await assertSucceeds(setDoc(doc(com, 'correos', 'cr-t1'), correoDoc({ tipo: 'compra-por-confirmar', paraCorreo: CORREOS.coordproyecto })));
  await assertSucceeds(setDoc(doc(bodCom, 'correos', 'cr-t1b'), correoDoc({ tipo: 'compra-por-confirmar', paraCorreo: CORREOS.coordproyecto })));
  await assertFails(setDoc(doc(cProy, 'correos', 'cr-t1x'), correoDoc({ tipo: 'compra-por-confirmar', paraCorreo: CORREOS.coordproyecto })));
  await assertFails(setDoc(doc(bod, 'correos', 'cr-t1y'), correoDoc({ tipo: 'compra-por-confirmar', paraCorreo: CORREOS.coordproyecto })));

  // compra-por-autorizar: Bodega, Compras, CoordProyecto, CoordCompras SÍ; Colaborador y Admin NO.
  await assertSucceeds(setDoc(doc(bod, 'correos', 'cr-t2'), correoDoc({ tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras' })));
  await assertSucceeds(setDoc(doc(cProy, 'correos', 'cr-t2b'), correoDoc({ tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras' })));
  await assertSucceeds(setDoc(doc(cCom, 'correos', 'cr-t2c'), correoDoc({ tipo: 'compra-por-autorizar', paraCorreo: 'rol:gerente-general' })));
  await assertFails(setDoc(doc(col, 'correos', 'cr-t2x'), correoDoc({ tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras' })));
  await assertFails(setDoc(doc(adm, 'correos', 'cr-t2y'), correoDoc({ tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras' })));

  // compra-por-gerente: CoordCompras, Gerente general y CoordProyecto SÍ; Compras, Bodega y otro Gerente NO.
  await assertSucceeds(setDoc(doc(cCom, 'correos', 'cr-t3'), correoDoc({ tipo: 'compra-por-gerente', paraCorreo: 'rol:gerente-general' })));
  await assertSucceeds(setDoc(doc(gerGen, 'correos', 'cr-t3b'), correoDoc({ tipo: 'compra-por-gerente', paraCorreo: 'rol:gerente-general' })));
  await assertFails(setDoc(doc(com, 'correos', 'cr-t3x'), correoDoc({ tipo: 'compra-por-gerente', paraCorreo: 'rol:gerente-general' })));
  await assertFails(setDoc(doc(otroGer, 'correos', 'cr-t3y'), correoDoc({ tipo: 'compra-por-gerente', paraCorreo: 'rol:gerente-general' })));

  // compra-devuelta: solo CoordProyecto.
  await assertSucceeds(setDoc(doc(cProy, 'correos', 'cr-t4'), correoDoc({ tipo: 'compra-devuelta', paraCorreo: CORREOS.asistente })));
  await assertFails(setDoc(doc(com, 'correos', 'cr-t4x'), correoDoc({ tipo: 'compra-devuelta', paraCorreo: CORREOS.asistente })));
  await assertFails(setDoc(doc(cCom, 'correos', 'cr-t4y'), correoDoc({ tipo: 'compra-devuelta', paraCorreo: CORREOS.asistente })));

  // compra-rechazada: Jefe, CoordCompras y Gerente general.
  await assertSucceeds(setDoc(doc(cCom, 'correos', 'cr-t5'), correoDoc({ tipo: 'compra-rechazada', paraCorreo: CORREOS.asistente })));
  await assertSucceeds(setDoc(doc(gerGen, 'correos', 'cr-t5b'), correoDoc({ tipo: 'compra-rechazada', paraCorreo: CORREOS.asistente })));
  await assertSucceeds(setDoc(doc(jef, 'correos', 'cr-t5x'), correoDoc({ tipo: 'compra-rechazada', paraCorreo: CORREOS.asistente })));
  await assertFails(setDoc(doc(jef, 'correos', 'cr-grupo'), correoDoc({ tipo: 'compra-rechazada', paraCorreo: 'rol:compras' })));
  await assertFails(setDoc(doc(otroGer, 'correos', 'cr-t5y'), correoDoc({ tipo: 'compra-rechazada', paraCorreo: CORREOS.asistente })));

  // pedido-entregado / pedido-no-entregado: solo Bodega y Jefe.
  await assertSucceeds(setDoc(doc(bod, 'correos', 'cr-t6'), correoDoc({ tipo: 'pedido-entregado', paraCorreo: CORREOS.colaborador, enlace: '#/inventario/pedidos/so-f4-1', total: 0 })));
  await assertSucceeds(setDoc(doc(jef, 'correos', 'cr-t6b'), correoDoc({ tipo: 'pedido-no-entregado', paraCorreo: CORREOS.colaborador, enlace: '#/inventario/pedidos/so-f4-2', total: 0 })));
  await assertFails(setDoc(doc(com, 'correos', 'cr-t6x'), correoDoc({ tipo: 'pedido-entregado', paraCorreo: CORREOS.colaborador, enlace: '#/inventario/pedidos/so-f4-3', total: 0 })));
  await assertFails(setDoc(doc(col, 'correos', 'cr-t6y'), correoDoc({ tipo: 'pedido-no-entregado', paraCorreo: CORREOS.colaborador, enlace: '#/inventario/pedidos/so-f4-4', total: 0 })));

  // Validaciones de forma: estado != pendiente, > 100 filas, enlace malo, paraCorreo malo, campo extra.
  await assertFails(setDoc(doc(bod, 'correos', 'cr-v1'), correoDoc({ estado: 'enviado' })));
  await assertFails(setDoc(doc(bod, 'correos', 'cr-v2'), correoDoc({ filas: Array.from({ length: 101 }, () => ({ articulo: 'X', cantidad: '1', valor: 1 })) })));
  await assertFails(setDoc(doc(bod, 'correos', 'cr-v3'), correoDoc({ enlace: 'https://sitio-malo.test/phishing' })));
  await assertFails(setDoc(doc(bod, 'correos', 'cr-v4'), correoDoc({ paraCorreo: 'rol:otro' })));
  await assertFails(setDoc(doc(bod, 'correos', 'cr-v5'), correoDoc({ extra: 'no' })));
});

await prueba('Correo: se deniegan id ausente, estado distinto, ruta de otro tipo, total y proyecto incorrectos', async () => {
  const bod = prueba_('asistente'), coord = prueba_('coordcompras');
  const ref = db => doc(db, 'correos', 'cr-validacion');
  await assertFails(setDoc(ref(bod), correoDoc({ enlace: '#/inventario/compras/co-ausente' })));
  await assertFails(setDoc(ref(coord), correoDoc({ tipo: 'compra-por-gerente', enlace: correoDoc().enlace })));
  await assertFails(setDoc(ref(coord), correoDoc({ tipo: 'compra-autorizada' })));
  await assertFails(setDoc(ref(bod), correoDoc({ enlace: '#/inventario/pedidos/co-f4-1' })));
  await assertFails(setDoc(ref(bod), correoDoc({ total: 120001 })));
  await assertFails(setDoc(ref(bod), correoDoc({ proyecto: 'Otro proyecto' })));
});

await prueba('Correo: se permite el lote legítimo de cada uno de los tipos de compra y pedido', async () => {
  const base = { proyecto: correoDoc().proyecto, valorAprox: 120000 };
  const cotizada = compra({ ...base, ...cotF2(120000, 1), proyectoId: 'PRU-01' });
  await sembrar(async d => {
    await setDoc(doc(d, 'proyectos', 'PRU-01'), { ...fichaF1, codigo: 'PRU-01', coordinadorCorreo: CORREOS.coordproyecto });
    await setDoc(doc(d, 'compras', 'co-cotiza'), compra({ ...base, proyectoId: 'PRU-01' }));
    await setDoc(doc(d, 'compras', 'co-devuelve'), cotizada);
    await setDoc(doc(d, 'compras', 'co-confirma'), cotizada);
    await setDoc(doc(d, 'compras', 'co-pasa'), compra({ ...base, valorAprox: 6000000 }));
    await setDoc(doc(d, 'compras', 'co-rechaza'), compra(base));
    for (const id of ['so-entrega', 'so-rechaza', 'so-sin-stock']) {
      await setDoc(doc(d, 'solicitudes', id), { proyecto: base.proyecto, estado: 'pendiente',
        ...(id === 'so-sin-stock' ? { lineas: [{ cantidad: 1 }], entregas: [{ entregado: 0 }] } : {}) });
    }
  });
  const transicion = (rol, col, id, cambios, tipo, total = 120000, crear = false) => {
    const db = prueba_(rol);
    return assertSucceeds(lote(db, b => {
      const op = doc(db, col, id), ruta = col === 'compras' ? 'compras' : 'pedidos';
      if (crear) b.set(op, cambios);
      else b.update(op, cambios);
      const paraCorreo = tipo === 'compra-por-autorizar' ? 'rol:coordcompras' : tipo === 'compra-por-gerente' ? 'rol:gerente-general'
        : tipo === 'compra-por-confirmar' ? CORREOS.coordproyecto : CORREOS.asistente;
      b.set(doc(db, 'correos', 'cr-lote-' + id), correoDoc({ tipo, paraCorreo, total, enlace: '#/inventario/' + ruta + '/' + id }));
    }));
  };
  const pruebaT7 = prueba_('asistente');
  await assertSucceeds(lote(pruebaT7, b => {
    b.set(doc(pruebaT7, 'compras', 'co-lista'), nueva('asistente', { ...base, pideRol: 'asistente', proyectoId: 'PRU-01' }));
    b.set(doc(pruebaT7, 'correos', 'cr-lista'), correoDoc({ tipo: 'compra-para-cotizar', paraCorreo: 'rol:compras', enlace: '#/inventario/compras/co-lista' }));
  }));
  await transicion('compras', 'compras', 'co-cotiza', cotF2(120000, 1), 'compra-por-confirmar');
  await transicion('asistente', 'compras', 'co-nueva', nueva('asistente', { ...base, pideRol: 'asistente' }), 'compra-por-autorizar', 120000, true);
  await transicion('coordproyecto', 'compras', 'co-confirma', { ...firmaF2, totalConfirmado: 120000 }, 'compra-por-autorizar');
  await transicion('coordcompras', 'compras', 'co-pasa', { ...decisionF2, estado: 'por-gerente', autorizaJefe: 'Coordina' }, 'compra-por-gerente', 6000000);
  const general = prueba_('gerente');
  const decision = correoDoc({ enlace: '#/inventario/compras/co-pasa', total: 6000000, por: CORREOS.gerente, en: H2[1].fecha, resumen: 'autorizado' });
  const firmar = paraCorreo => lote(general, b => {
    b.update(doc(general,'compras','co-pasa'), { ...decisionF2, historial: H2, autorizaCorreo: CORREOS.gerente });
    b.set(doc(general,'correos','cr-decidio'), { ...decision, tipo: 'compra-gerente-decidio', paraCorreo });
    b.set(doc(general,'correos','cr-autorizada'), { ...decision, tipo: 'compra-autorizada', paraCorreo: 'rol:compras' });
  });
  await assertFails(firmar('rol:compras'));
  await assertSucceeds(firmar('rol:gerente-general'));
  await transicion('coordproyecto', 'compras', 'co-devuelve', { estado: 'pedido', motivoDevolucion: 'Revisar precio', historial: H2 }, 'compra-devuelta');
  await transicion('coordcompras', 'compras', 'co-rechaza', { ...decisionF2, estado: 'rechazado', motivoRechazo: 'Ya hay' }, 'compra-rechazada');
  const entrega = { entregadaPor: 'Bodega', fechaEntrega: H1[0].fecha };
  await transicion('asistente', 'solicitudes', 'so-entrega', { ...entrega, estado: 'entregada' }, 'pedido-entregado', 0);
  await transicion('asistente', 'solicitudes', 'so-rechaza', { ...entrega, estado: 'rechazada', motivo: 'Sin existencias' }, 'pedido-no-entregado', 0);
  await transicion('asistente', 'solicitudes', 'so-sin-stock', { ...entrega, avance: 1, entregas: [{ entregado: 0, estado: 'sin-stock' }] }, 'pedido-no-entregado', 0);
});

await prueba('F4 · el robot NO crea compras ni toca usuarios ni ajustes; alertas y estado/automatizaciones', async () => {
  const rOk = robotAuto(), rOtro = robotAuto('otro-uid-f4');
  const jef = await cuenta('f4Jef3', 'jefe'), adm = await cuenta('f4Adm3', 'admin'), com = prueba_('compras'), ger = prueba_('gerente');

  // El robot lee usuarios y proyectos, pero NO escribe ni borra compras ni usuarios ni ajustes.
  await assertSucceeds(getDocs(collection(rOk, 'usuarios')));
  await assertSucceeds(getDocs(collection(rOk, 'proyectos')));
  await assertFails(setDoc(doc(rOk, 'compras', 'co-robot'), nueva('compras', { pideRol: 'compras' })));
  await assertFails(setDoc(doc(rOk, 'usuarios', 'u-robot'), { nombre: 'Robot', correo: 'robot.automatizaciones@example.com', rol: 'admin', codigo: 'X', activo: true, en: '2026-12-16' }));
  await assertFails(updateDoc(doc(rOk, 'usuarios', 'u-f4-1'), { rol: 'admin' }));
  await assertFails(deleteDoc(doc(rOk, 'usuarios', 'u-f4-1')));
  await assertFails(getDoc(doc(rOk, 'ajustes', 'automatizaciones')));
  await assertFails(setDoc(doc(rOk, 'ajustes', 'automatizaciones'), { uid: 'hack' }));

  // alertas: solo el robot lee y escribe (nadie borra).
  await assertSucceeds(getDocs(collection(rOk, 'alertas')));
  await assertSucceeds(setDoc(doc(rOk, 'alertas', 'presupuesto_PCN-01_100'), alertaDoc({ umbral: 100, pct: 102, gasto: 1020000 })));
  await assertFails(deleteDoc(doc(rOk, 'alertas', 'presupuesto_PCN-01_80')));
  for (const db of [rOtro, jef, adm, ger, com, anonimo()]) {
    await assertFails(getDoc(doc(db, 'alertas', 'presupuesto_PCN-01_80')));
    await assertFails(setDoc(doc(db, 'alertas', 'presupuesto_X_80'), alertaDoc()));
  }

  // estado/automatizaciones: Jefe, Admin y robot hacen get; nadie list; solo robot escribe.
  await assertSucceeds(getDoc(doc(rOk, 'estado', 'automatizaciones')));
  await assertSucceeds(getDoc(doc(jef, 'estado', 'automatizaciones')));
  await assertSucceeds(getDoc(doc(adm, 'estado', 'automatizaciones')));
  await assertSucceeds(getDoc(doc(prueba_('jefe'), 'estado', 'automatizaciones')));
  await assertSucceeds(getDoc(doc(prueba_('admin'), 'estado', 'automatizaciones')));
  await assertFails(getDocs(collection(jef, 'estado')));
  await assertFails(getDocs(collection(rOk, 'estado')));
  await assertSucceeds(setDoc(doc(rOk, 'estado', 'automatizaciones'), estadoAutoDoc({ correosEnviadosHoy: 5 })));
  for (const db of [rOtro, ger, com, anonimo()]) {
    await assertFails(getDoc(doc(db, 'estado', 'automatizaciones')));
  }
  for (const db of [rOtro, jef, adm, ger, com]) {
    await assertFails(setDoc(doc(db, 'estado', 'automatizaciones'), estadoAutoDoc()));
  }
});

console.log('Aviso de privacidad apagado');
await limpiar();
await sembrar(db => setDoc(doc(db, 'articulos', 'aviso'), { nombre: 'Guantes', cantidad: 3 }));
await prueba('aviso apagado: la cuenta propia sin aceptación sigue leyendo artículos', async () => {
  const db = await cuenta('avisoDemo', 'asistente');
  await assertSucceeds(getDoc(doc(db, 'articulos', 'aviso')));
});
await env.cleanup();

console.log('Aviso de privacidad activo');
const reglasAviso = reglasDemo.replace('function avisoPrivacidadActivo() { return false; }', 'function avisoPrivacidadActivo() { return true; }');
if (reglasAviso === reglasDemo) throw new Error('No se pudo activar el aviso de privacidad para las pruebas');
const envAviso = await initializeTestEnvironment({ projectId: 'demo-reglas', firestore: { rules: reglasAviso } });
const dbAviso = (uid, email = correoCuenta(uid)) => envAviso.authenticatedContext(uid, {
  email, email_verified: true, firebase: { sign_in_provider: 'password' }
}).firestore();
const aceptacion = (version = 1, aceptoEn = serverTimestamp()) => ({ version, aceptoEn });
const perfilAviso = (db, uid = 'avisoDueno') => doc(db, 'usuarios', uid);
const guardarAviso = (db, privacidad = aceptacion()) => updateDoc(perfilAviso(db), { privacidad });
const datosAviso = db => [
  getDoc(doc(db, 'articulos', 'aviso')),
  getDoc(doc(db, 'equipos', 'aviso')),
  getDocs(collection(db, 'compras'))
];
try {
  await envAviso.clearFirestore();
  await envAviso.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    const perfil = (uid, rol, extra) => ({ nombre: 'Persona de prueba local', correo: correoCuenta(uid), rol, activo: true, ...extra });
    await Promise.all([
      setDoc(doc(db, 'articulos', 'aviso'), { nombre: 'Guantes', cantidad: 3 }),
      setDoc(doc(db, 'equipos', 'aviso'), { serial: 'ABC' }),
      setDoc(perfilAviso(db), perfil('avisoDueno', 'asistente', { permisos: { equipos: 'ver' } })),
      setDoc(perfilAviso(db, 'avisoAdmin'), perfil('avisoAdmin', 'admin', { privacidad: aceptacion() })),
      setDoc(perfilAviso(db, 'avisoAjeno'), perfil('avisoAjeno', 'asistente', { privacidad: aceptacion() }))
    ]);
  });
  const dueno = dbAviso('avisoDueno');
  await prueba('aviso activo: sin aceptación no lee artículos, equipos ni compras', () => Promise.all(datosAviso(dueno).map(assertFails)));
  await prueba('aviso activo: sin aceptación no escribe datos de trabajo', () => assertFails(crearArticulo(dueno, 'sin-aviso', { nombre: 'Guantes', cantidad: 0, bodega: 'Riohacha' })));
  await prueba('aviso activo: sin aceptación aún lee su propio perfil', () => assertSucceeds(getDoc(perfilAviso(dueno))));
  await prueba('aviso activo: deniega una fecha de aceptación inventada', () => assertFails(guardarAviso(dueno, aceptacion(1, Timestamp.fromMillis(1)))));
  for (const version of [0, -1, 1.5, 99999, '1']) {
    await prueba(`aviso activo: deniega la versión ${JSON.stringify(version)}`, () => assertFails(guardarAviso(dueno, aceptacion(version))));
  }
  await prueba('aviso activo: deniega una clave extra en la aceptación', () => assertFails(guardarAviso(dueno, { ...aceptacion(), extra: true })));
  await prueba('aviso activo: no permite cambiar el rol a la vez que se acepta', () => assertFails(updateDoc(perfilAviso(dueno), { privacidad: aceptacion(), rol: 'gerente' })));
  await prueba('aviso activo: ni el Administrador puede aceptar por otra cuenta', () => assertFails(guardarAviso(dbAviso('avisoAdmin'))));
  await prueba('aviso activo: otra persona no puede aceptar por el dueño', () => assertFails(guardarAviso(dbAviso('avisoAjeno'))));
  await prueba('aviso activo: tras aceptar con la hora del servidor puede leer los datos', async () => {
    await assertSucceeds(guardarAviso(dueno));
    await Promise.all(datosAviso(dueno).map(assertSucceeds));
  });
  await prueba('aviso activo: puede subir de versión y se deniega volver de 2 a 1', async () => {
    await assertSucceeds(guardarAviso(dueno, aceptacion(2)));
    await assertFails(guardarAviso(dueno, aceptacion(1)));
  });
  await prueba('aviso activo: las personas de prueba leen como siempre y no necesitan aceptar', async () => {
    await assertSucceeds(getDoc(doc(dbAviso('uid-asistente', CORREOS.asistente), 'articulos', 'aviso')));
    await assertSucceeds(getDoc(doc(dbAviso('uid-equipos', CORREOS.equipos), 'equipos', 'aviso')));
  });
} finally {
  await envAviso.cleanup();
}
console.log(`\n${ok} pruebas bien, ${fallas.length} con falla.`);
if (fallas.length) { console.log('Fallaron:\n - ' + fallas.join('\n - ')); process.exit(1); }
