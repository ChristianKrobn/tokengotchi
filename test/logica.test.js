// Pruebas de la lógica pura, sin VS Code: se reemplaza el módulo 'vscode' por un objeto vacío.
const Module = require('module');
const cargarOriginal = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === 'vscode') return {};
  return cargarOriginal.call(this, pedido, ...resto);
};
const assert = require('assert');
const { estadoNuevo, avanzar, hacer, etapaDe, animoDe, despertarPorTarea, MALHUMOR_MS, aplicarTokens } = require('../extension.js')._interno;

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

prueba('mientras Claude trabaja solo come', () => {
  const e = estadoNuevo();
  const antes = { ...e };
  for (const accion of ['jugar', 'dormir', 'limpiar', 'mimo']) {
    const r = hacer(e, accion, 'tokens', true);
    assert.strictEqual(r.frase, 'ocupado', accion);
    assert.strictEqual(r.anim, 'no', accion);
  }
  assert.deepStrictEqual(e, antes); // no cambió nada
  assert.strictEqual(hacer(e, 'galleta', 'tokens', true).anim, 'comer');
});

prueba('si lo despierta una tarea queda de mal humor, y una galleta se lo pasa', () => {
  const e = estadoNuevo();
  const ahora = Date.now();
  hacer(e, 'dormir');
  const felicidad = e.felicidad;
  despertarPorTarea(e, ahora);
  assert.strictEqual(e.durmiendo, false);
  assert.strictEqual(e.felicidad, felicidad - 8);
  assert.strictEqual(animoDe(e, null, ahora + 1000), 'malhumor');
  assert.strictEqual(animoDe(e, null, ahora + MALHUMOR_MS + 1) === 'malhumor', false); // se le pasa solo
  e.saciedad = 50;
  hacer(e, 'galleta');
  assert.strictEqual(animoDe(e, null, ahora + 1000) === 'malhumor', false);
});

prueba('los tokens que lo despiertan también lo ponen de mal humor; el botón no', () => {
  const e = estadoNuevo();
  hacer(e, 'dormir');
  const r = aplicarTokens(e, { esfuerzo: 200000, crudos: 50000 }, 40000);
  assert.strictEqual(r.frase, 'despertado');
  assert.strictEqual(animoDe(e, null), 'malhumor');
  const otro = estadoNuevo();
  hacer(otro, 'dormir');
  hacer(otro, 'dormir'); // despertar con el botón
  assert.strictEqual(otro.malhumorHasta, 0);
});

prueba('OmegaTokenmon pide 500 galletas y 30 días de cuidado', () => {
  const e = estadoNuevo();
  e.galletas = 800;
  e.diasCuidado = 29;
  assert.strictEqual(etapaDe(e).id, 'mega');
  e.diasCuidado = 30;
  assert.strictEqual(etapaDe(e).id, 'leyenda');
  e.galletas = 499;
  assert.strictEqual(etapaDe(e).id, 'mega');
});

prueba('los días de cuidado cuentan días distintos con galleta', () => {
  const e = estadoNuevo();
  e.saciedad = 10;
  hacer(e, 'galleta');
  hacer(e, 'galleta');
  assert.strictEqual(e.diasCuidado, 1);
  e.ultimoDiaCuidado = 'otro día';
  hacer(e, 'galleta');
  assert.strictEqual(e.diasCuidado, 2);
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
  assert.strictEqual(etapaDe(e).id, 'novato');
});

prueba('ánimo con hambre', () => {
  const e = estadoNuevo();
  e.saciedad = 10;
  assert.strictEqual(animoDe(e), 'hambre');
});

prueba('modo tokens: jugar no gasta energía', () => {
  const e = estadoNuevo();
  hacer(e, 'jugar', 'tokens');
  assert.strictEqual(e.energia, 80);
  assert.strictEqual(e.felicidad, 85);
  assert.strictEqual(e.saciedad, 67);
});

prueba('modo tiempo: jugar cansa como antes', () => {
  const e = estadoNuevo();
  hacer(e, 'jugar', 'tiempo');
  assert.strictEqual(e.energia, 68);
});

prueba('modo tokens: estar despierto no gasta energía', () => {
  const e = estadoNuevo();
  avanzar(e, e.ultimo + 5 * 3600 * 1000, 0.25, false);
  assert.strictEqual(e.energia, 80);
  assert.ok(e.saciedad < 70, 'el hambre sigue corriendo');
});

prueba('modo tokens: dormir igual recupera energía', () => {
  const e = estadoNuevo();
  e.energia = 20; e.durmiendo = true;
  avanzar(e, e.ultimo + 3600 * 1000, 0.25, false);
  assert.strictEqual(e.energia, 60);
});

prueba('modo tokens: descansando (Claude sin trabajar) recupera energía', () => {
  const e = estadoNuevo();
  e.energia = 30;
  avanzar(e, e.ultimo + 2 * 3600 * 1000, 0.25, false, true);
  assert.strictEqual(e.energia, 50);
});

prueba('modo tokens: mientras Claude trabaja, despierto no recupera', () => {
  const e = estadoNuevo();
  e.energia = 30;
  avanzar(e, e.ultimo + 2 * 3600 * 1000, 0.25, false, false);
  assert.strictEqual(e.energia, 30);
});

console.log(`\n${ok} pruebas OK`);
