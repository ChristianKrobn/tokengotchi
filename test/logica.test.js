// Pruebas de la lógica pura, sin VS Code: se reemplaza el módulo 'vscode' por un objeto vacío.
const Module = require('module');
const cargarOriginal = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === 'vscode') return {};
  return cargarOriginal.call(this, pedido, ...resto);
};
const assert = require('assert');
const { estadoNuevo, avanzar, hacer, etapaDe, animoDe } = require('../extension.js')._interno;

const HORA = 3600 * 1000;
let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('✔', nombre); };

prueba('el tiempo baja la saciedad', () => {
  const e = estadoNuevo();
  avanzar(e, e.ultimo + 2 * HORA);
  assert.strictEqual(Math.round(e.saciedad), 54);
});

prueba('el tiempo fuera se limita a 48 h', () => {
  const e = estadoNuevo();
  avanzar(e, e.ultimo + 500 * HORA);
  assert.ok(e.saciedad === 0 && e.energia === 0);
});

prueba('dormir recupera energía y se despierta solo', () => {
  const e = estadoNuevo();
  hacer(e, 'dormir');
  avanzar(e, e.ultimo + 2 * HORA);
  assert.strictEqual(e.energia, 100);
  assert.strictEqual(e.durmiendo, false);
});

prueba('una galleta suma saciedad y deja migas', () => {
  const e = estadoNuevo();
  const r = hacer(e, 'galleta');
  assert.strictEqual(r.anim, 'comer');
  assert.strictEqual(e.galletas, 1);
  assert.strictEqual(e.saciedad, 88);
  assert.strictEqual(e.limpieza, 93);
});

prueba('llena no come más', () => {
  const e = estadoNuevo();
  e.saciedad = 96;
  const r = hacer(e, 'galleta');
  assert.strictEqual(r.anim, 'no');
  assert.strictEqual(e.galletas, 0);
});

prueba('sin energía no juega', () => {
  const e = estadoNuevo();
  e.energia = 10;
  assert.strictEqual(hacer(e, 'jugar').anim, 'no');
});

prueba('dormido no come', () => {
  const e = estadoNuevo();
  hacer(e, 'dormir');
  assert.strictEqual(hacer(e, 'galleta').anim, 'no');
});

prueba('crece en la galleta 10', () => {
  const e = estadoNuevo();
  e.galletas = 9; e.saciedad = 10;
  const r = hacer(e, 'galleta');
  assert.strictEqual(r.anim, 'crecer');
  assert.strictEqual(etapaDe(e).nombre, 'Chispa');
});

prueba('ánimo con hambre', () => {
  const e = estadoNuevo();
  e.saciedad = 10;
  assert.strictEqual(animoDe(e), 'Con hambre');
});

console.log(`\n${ok} pruebas OK`);
