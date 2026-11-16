// Pruebas de los límites de 5 h / semana y del script de la barra de estado.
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
const { execFileSync } = require('child_process');
const { leerLimites } = require('../limites.js');
const { combinar } = require('../statusline.js');
const { estadoNuevo, animoDe, aplicarTokens } = require('../extension.js')._interno;

let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('✔', nombre); };
const ahoraSeg = Math.floor(Date.now() / 1000);

prueba('combinar conserva una ventana que faltó si sigue vigente', () => {
  const previos = { five_hour: { used_percentage: 40, resets_at: ahoraSeg + 3600 }, seven_day: { used_percentage: 10, resets_at: ahoraSeg - 10 } };
  const r = combinar({ seven_day: { used_percentage: 12, resets_at: ahoraSeg + 86400 } }, previos, ahoraSeg);
  assert.strictEqual(r.five_hour.used_percentage, 40);
  assert.strictEqual(r.seven_day.used_percentage, 12);
  assert.strictEqual(combinar({}, previos, ahoraSeg).seven_day, null, 'la vencida se descarta');
});

prueba('el script guarda los límites y muestra la línea', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-sl-'));
  const entrada = JSON.stringify({ rate_limits: {
    five_hour: { used_percentage: 42.4, resets_at: ahoraSeg + 7200 },
    seven_day: { used_percentage: 18, resets_at: ahoraSeg + 3 * 86400 },
  } });
  const salida = execFileSync(process.execPath, [path.join(__dirname, '..', 'statusline.js')], {
    input: entrada, env: { ...process.env, CLAUDE_CONFIG_DIR: base }, encoding: 'utf8',
  });
  assert.match(salida, /5h 42%/);
  assert.match(salida, /semana 18%/);
  const lim = leerLimites(base, Date.now(), false);
  assert.strictEqual(lim.cinco.pct, 42.4);
  assert.strictEqual(lim.semana.pct, 18);
  fs.rmSync(base, { recursive: true, force: true });
});

prueba('sin rate_limits no rompe ni borra lo guardado', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-sl-'));
  const salida = execFileSync(process.execPath, [path.join(__dirname, '..', 'statusline.js')], {
    input: '{}', env: { ...process.env, CLAUDE_CONFIG_DIR: base }, encoding: 'utf8',
  });
  assert.match(salida, /Claudegotchi/);
  assert.strictEqual(leerLimites(base, Date.now(), false), null);
  fs.rmSync(base, { recursive: true, force: true });
});

prueba('una ventana vencida cuenta como 0 %', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-l-'));
  fs.mkdirSync(path.join(base, 'claudegotchi'));
  fs.writeFileSync(path.join(base, 'claudegotchi', 'limites.json'), JSON.stringify({
    five_hour: { used_percentage: 90, resets_at: ahoraSeg - 60 },
  }));
  assert.strictEqual(leerLimites(base, Date.now(), false).cinco.pct, 0);
  fs.rmSync(base, { recursive: true, force: true });
});

prueba('usa la copia de .claude.json si es más nueva', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-c-'));
  const en2h = new Date((ahoraSeg + 7200) * 1000).toISOString();
  fs.writeFileSync(path.join(base, '.claude.json'), JSON.stringify({
    cachedUsageUtilization: { fetchedAtMs: Date.now() - 3 * 3600 * 1000, utilization: {
      five_hour: { utilization: 33, resets_at: en2h }, seven_day: { utilization: 7, resets_at: en2h },
    } },
  }));
  const lim = leerLimites(base);
  assert.strictEqual(lim.origen, 'cache');
  assert.strictEqual(lim.cinco.pct, 33);
  assert.strictEqual(lim.antiguedad, 'hace 3 h');

  // Si la barra de estado escribió algo más nuevo, gana la barra.
  fs.mkdirSync(path.join(base, 'claudegotchi'));
  fs.writeFileSync(path.join(base, 'claudegotchi', 'limites.json'), JSON.stringify({
    five_hour: { used_percentage: 50, resets_at: ahoraSeg + 3600 }, actualizado: Date.now(),
  }));
  const lim2 = leerLimites(base);
  assert.strictEqual(lim2.origen, 'statusline');
  assert.strictEqual(lim2.cinco.pct, 50);
  assert.strictEqual(lim2.antiguedad, '');
  fs.rmSync(base, { recursive: true, force: true });
});

prueba('el ánimo sigue a los límites', () => {
  const e = estadoNuevo();
  assert.strictEqual(animoDe(e, { cinco: { pct: 65 } }), 'Estresado');
  assert.strictEqual(animoDe(e, { cinco: { pct: 90 } }), 'En pánico');
  assert.strictEqual(animoDe(e, { semana: { pct: 100 } }), 'Sin pilas (límite)');
  assert.strictEqual(animoDe(e, null), 'Tranqui');
});

prueba('cerca del límite cada token entristece más', () => {
  const a = estadoNuevo(), b = estadoNuevo();
  aplicarTokens(a, { esfuerzo: 400000, crudos: 1, mensajes: 1 }, 40000, 0);
  aplicarTokens(b, { esfuerzo: 400000, crudos: 1, mensajes: 1 }, 40000, 100);
  assert.strictEqual(70 - a.felicidad, 5);
  assert.strictEqual(70 - b.felicidad, 10);
});

console.log(`\n${ok} pruebas OK`);
