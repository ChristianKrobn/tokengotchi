// Barra de estado (statusline.js): el dato de cuota más nuevo gana aunque otra sesión repita uno viejo.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-barra-'));
process.env.CLAUDE_CONFIG_DIR = base;
const { procesar, ARCHIVO_LIMITES } = require('../statusline.js');

let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('✔', nombre); };
const ahoraSeg = Math.floor(Date.now() / 1000);
const rl = (p) => ({ five_hour: { used_percentage: p, resets_at: ahoraSeg + 3600 } });
const guardado = () => JSON.parse(fs.readFileSync(ARCHIVO_LIMITES, 'utf8')).five_hour.used_percentage;

prueba('una sesión quieta no pisa el dato nuevo de otra', () => {
  procesar(JSON.stringify({ session_id: 'a', rate_limits: rl(10) }), ahoraSeg);
  procesar(JSON.stringify({ session_id: 'b', rate_limits: rl(30) }), ahoraSeg);
  const linea = procesar(JSON.stringify({ session_id: 'a', rate_limits: rl(10) }), ahoraSeg);
  assert.ok(linea.includes('5h 30%'), linea);
  assert.strictEqual(guardado(), 30);
});

prueba('si la misma sesión trae un dato distinto, se toma', () => {
  const linea = procesar(JSON.stringify({ session_id: 'a', rate_limits: rl(12) }), ahoraSeg);
  assert.ok(linea.includes('5h 12%'), linea);
  assert.strictEqual(guardado(), 12);
});

prueba('sin rate_limits muestra lo guardado', () => {
  const linea = procesar(JSON.stringify({ session_id: 'c' }), ahoraSeg);
  assert.ok(linea.includes('5h 12%'), linea);
});

prueba('recuerda como mucho 20 sesiones', () => {
  for (let i = 0; i < 30; i++) procesar(JSON.stringify({ session_id: 's' + i, rate_limits: rl(i) }), ahoraSeg);
  const sesiones = JSON.parse(fs.readFileSync(path.join(base, 'tokengotchi', 'barra-sesiones.json'), 'utf8'));
  assert.strictEqual(Object.keys(sesiones).length, 20);
  assert.ok('s29' in sesiones && !('s0' in sesiones));
});

fs.rmSync(base, { recursive: true, force: true });
console.log(`barra: ${ok} pruebas OK`);
