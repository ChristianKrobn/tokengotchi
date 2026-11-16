// Pruebas del lector de tokens y de cómo afectan a la mascota.
const Module = require('module');
const cargarOriginal = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === 'vscode') return {};
  return cargarOriginal.call(this, pedido, ...resto);
};
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { LectorTokens, sumarLineas, esfuerzo } = require('../tokens.js');
const { estadoNuevo, aplicarTokens, formatoTokens } = require('../extension.js')._interno;

let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('✔', nombre); };

const linea = (id, u) => JSON.stringify({ type: 'assistant', uuid: 'u-' + id + Math.random(), message: { id, role: 'assistant', usage: u } });
const USO = { input_tokens: 10, cache_creation_input_tokens: 1000, cache_read_input_tokens: 100000, output_tokens: 500 };

prueba('esfuerzo pondera salida x5 y caché leída x0,1', () => {
  assert.strictEqual(esfuerzo(USO), 10 + 1000 + 2500 + 10000);
});

prueba('una respuesta repartida en varias líneas cuenta una sola vez', () => {
  const texto = [linea('msg_1', USO), linea('msg_1', USO), linea('msg_2', USO), '{"type":"user"}', 'basura'].join('\n');
  const t = sumarLineas(texto, new Set());
  assert.strictEqual(t.mensajes, 2);
});

prueba('el lector ignora la historia vieja y cuenta solo lo nuevo', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-'));
  const dir = path.join(base, 'projects', 'proyecto');
  fs.mkdirSync(dir, { recursive: true });
  const archivo = path.join(dir, 'sesion.jsonl');
  fs.writeFileSync(archivo, linea('viejo', USO) + '\n');

  const lector = new LectorTokens();
  assert.strictEqual(lector.leer(base).mensajes, 0, 'la historia previa no cuenta');

  fs.appendFileSync(archivo, linea('nuevo', USO) + '\n' + linea('a-medias', USO).slice(0, 40));
  assert.strictEqual(lector.leer(base).mensajes, 1, 'solo la línea completa');

  fs.appendFileSync(archivo, linea('a-medias', USO).slice(40) + '\n');
  // La línea cortada se completó con otro uuid aleatorio pero mismo message.id: se lee al terminar.
  assert.strictEqual(lector.leer(base).mensajes, 1, 'la línea que estaba a medias');

  const otra = path.join(dir, 'sesion2.jsonl');
  fs.writeFileSync(otra, linea('s2', USO) + '\n');
  assert.strictEqual(lector.leer(base).mensajes, 1, 'una sesión nueva se lee entera');

  // Se puede guardar y retomar.
  const retomado = new LectorTokens(JSON.parse(JSON.stringify(lector.exportar())));
  assert.strictEqual(retomado.leer(base).mensajes, 0);
  fs.rmSync(base, { recursive: true, force: true });
});

prueba('los tokens cansan, dan hambre y ponen triste', () => {
  const e = estadoNuevo();
  const r = aplicarTokens(e, { esfuerzo: 200000, crudos: 1500000, mensajes: 10 }, 40000);
  assert.strictEqual(e.energia, 77.5);
  assert.strictEqual(e.saciedad, 62.5);
  assert.strictEqual(e.felicidad, 68);
  assert.strictEqual(e.tokensHoy, 1500000);
  assert.strictEqual(r.anim, 'agotado');
});

prueba('pocos tokens no hacen escándalo', () => {
  const e = estadoNuevo();
  assert.strictEqual(aplicarTokens(e, { esfuerzo: 15000, crudos: 100000, mensajes: 1 }, 40000), null);
});

prueba('trabajar cansado entristece el doble', () => {
  const e = estadoNuevo();
  e.energia = 10;
  aplicarTokens(e, { esfuerzo: 40000, crudos: 1, mensajes: 1 }, 40000);
  assert.strictEqual(Math.round(e.felicidad * 10) / 10, 69.2);
});

prueba('usar tokens lo despierta', () => {
  const e = estadoNuevo();
  e.durmiendo = true;
  aplicarTokens(e, { esfuerzo: 80000, crudos: 1, mensajes: 1 }, 40000);
  assert.strictEqual(e.durmiendo, false);
});

prueba('formato de tokens', () => {
  assert.strictEqual(formatoTokens(1500000), '1.5M');
  assert.strictEqual(formatoTokens(2000000), '2M');
  assert.strictEqual(formatoTokens(45200), '45k');
});

console.log(`\n${ok} pruebas OK`);
