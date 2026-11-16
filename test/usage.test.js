// Pruebas de la lectura de `claude -p /usage`.
// Con REAL=1 además ejecuta el claude instalado (no gasta tokens).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parsearUsage, parsearFecha, consultarUsage } = require('../usage.js');
const { leerLimites } = require('../limites.js');

let ok = 0;
const prueba = async (nombre, fn) => { await fn(); ok++; console.log('✔', nombre); };

const SALIDA = `You are currently using your subscription to power your Claude Code usage

Current session: 12% used · resets Nov 16, 12:29am (America/Buenos_Aires)
Current week (all models): 2% used · resets Nov 22, 12:59pm (America/Buenos_Aires)
Current week (Fable): 0% used · resets Nov 22, 1pm (America/Buenos_Aires)

What's contributing to your limits usage?
`;

(async () => {
  const ahora = new Date(2026, 10, 15, 21, 0); // 15 nov 2026, 21:00

  await prueba('lee los porcentajes de la sesión y de la semana', () => {
    const r = parsearUsage(SALIDA, ahora);
    assert.strictEqual(r.five_hour.used_percentage, 12);
    assert.strictEqual(r.seven_day.used_percentage, 2, 'usa "all models", no la de Fable');
  });

  await prueba('lee las fechas de renovación en hora local', () => {
    const r = parsearUsage(SALIDA, ahora);
    const d = new Date(r.five_hour.resets_at * 1000);
    assert.deepStrictEqual([d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()], [10, 16, 0, 29]);
    const s = new Date(r.seven_day.resets_at * 1000);
    assert.deepStrictEqual([s.getDate(), s.getHours(), s.getMinutes()], [22, 12, 59]);
  });

  await prueba('am/pm y horas sin minutos', () => {
    const h = (t) => new Date(parsearFecha(t, ahora) * 1000).getHours();
    assert.strictEqual(h('Nov 22, 1pm'), 13);
    assert.strictEqual(h('Nov 22, 12pm'), 12);
    assert.strictEqual(h('Nov 22, 12:05am'), 0);
  });

  await prueba('una fecha de enero en diciembre pasa al año siguiente', () => {
    const dic = new Date(2026, 11, 30, 10, 0);
    assert.strictEqual(new Date(parsearFecha('Jan 2, 9am', dic) * 1000).getFullYear(), 2027);
  });

  await prueba('tolera variaciones del formato', () => {
    const r = parsearUsage('Current session (5h): 40 % · resets Nov 16, 3pm\nCurrent week (Opus): 9% used', ahora);
    assert.strictEqual(r.five_hour.used_percentage, 40);
    assert.strictEqual(r.seven_day.used_percentage, 9, 'sin "all models" usa la primera semana');
  });

  await prueba('salida sin porcentajes devuelve null', () => {
    assert.strictEqual(parsearUsage('Error: not logged in'), null);
  });

  if (process.env.REAL === '1') {
    await prueba('consulta real con el claude instalado', async () => {
      const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-u-'));
      const r = await consultarUsage(base, '');
      console.log('   ', JSON.stringify(r));
      const lim = leerLimites(base, Date.now(), false);
      assert.strictEqual(lim.origen, 'usage');
      assert.ok(lim.cinco && typeof lim.cinco.pct === 'number');
      fs.rmSync(base, { recursive: true, force: true });
    });
  }

  console.log(`\n${ok} pruebas OK`);
})().catch((e) => { console.error('✘', e); process.exit(1); });
