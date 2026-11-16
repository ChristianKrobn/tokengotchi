// Pruebas de la actividad en vivo: eventos de las transcripciones y minis (agentes).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { eventosDeLinea, LectorTokens } = require('../tokens.js');
const { Actividad } = require('../actividad.js');

let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('✔', nombre); };
const ahoraIso = () => new Date().toISOString();

// Líneas con la misma forma que las transcripciones reales de Claude Code.
const L = {
  prompt: (s) => ({ type: 'user', sessionId: s, timestamp: ahoraIso(), message: { role: 'user', content: [{ type: 'text', text: 'hola' }] } }),
  herramienta: (s, nombre, id = 'toolu_x') => ({ type: 'assistant', sessionId: s, timestamp: ahoraIso(), message: { id: 'msg_' + Math.random(), role: 'assistant', stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name: nombre, input: {} }] } }),
  agente: (s, id, tipo) => ({ type: 'assistant', sessionId: s, timestamp: ahoraIso(), message: { id: 'msg_' + Math.random(), role: 'assistant', stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name: 'Agent', input: { subagent_type: tipo, description: 'Investigar algo' } }] } }),
  resultado: (s, id, extra = {}) => ({ type: 'user', sessionId: s, timestamp: ahoraIso(), toolUseResult: extra.status ? { status: extra.status } : undefined, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: !!extra.error, content: 'ok' }] } }),
  fin: (s) => ({ type: 'assistant', sessionId: s, timestamp: ahoraIso(), message: { id: 'msg_' + Math.random(), role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Listo.' }] } }),
};

prueba('reconoce pedido, herramienta, agente, resultado y fin', () => {
  const tipos = (o, ctx) => eventosDeLinea(o, ctx).map((e) => e.tipo);
  assert.deepStrictEqual(tipos(L.prompt('s')), ['prompt']);
  assert.deepStrictEqual(tipos(L.herramienta('s', 'Bash')), ['herramienta']);
  assert.deepStrictEqual(tipos(L.agente('s', 'toolu_a', 'Explore')), ['agenteNuevo']);
  assert.deepStrictEqual(tipos(L.resultado('s', 'toolu_a')), ['resultado']);
  assert.deepStrictEqual(tipos(L.fin('s')), ['escribiendo', 'finTurno']);
  // Dentro de un subagente, un Agent no crea otro mini y no termina el turno.
  assert.deepStrictEqual(tipos(L.fin('s'), { agentId: 'abc' }), ['escribiendo']);
});

prueba('un turno completo con un mini que sale y vuelve', () => {
  const act = new Actividad();
  const ev = (o, ctx) => eventosDeLinea(o, ctx);
  let r = act.procesar(ev(L.prompt('s1')));
  assert.deepStrictEqual(r.map((x) => x.clave), ['prompt']);
  assert.strictEqual(act.foto().trabajando, true);

  act.procesar(ev(L.herramienta('s1', 'Read')));
  assert.strictEqual(act.foto().herramienta, 'Read');

  r = act.procesar(ev(L.agente('s1', 'toolu_a', 'Explore')));
  assert.deepStrictEqual(r.map((x) => x.clave), ['agenteSale']);
  assert.strictEqual(act.foto().agentes.length, 1);

  // Lo que hace el subagente se ve en su mini.
  act.procesar(ev(L.herramienta('s1', 'Grep'), { agentId: 'abc', toolUseId: 'toolu_a' }));
  assert.strictEqual(act.foto().agentes[0].herramienta, 'Grep');
  assert.strictEqual(act.foto().agentes[0].pasos, 1);

  r = act.procesar(ev(L.resultado('s1', 'toolu_a', { status: 'completed' })));
  assert.deepStrictEqual(r.map((x) => x.clave), ['agenteVuelve']);
  assert.strictEqual(act.foto().agentes.length, 0);

  act.procesar([{ tipo: 'tokens', sesion: 's1', esfuerzo: 50000, crudos: 300000, ts: Date.now() }]);
  r = act.procesar(ev(L.fin('s1')));
  const fin = r.find((x) => x.clave === 'fin');
  assert.ok(fin);
  assert.strictEqual(fin.herramientas, 2);
  assert.strictEqual(fin.agentes, 1);
  assert.strictEqual(fin.crudos, 300000);
  assert.strictEqual(act.foto().trabajando, false);
});

prueba('un agente en segundo plano no vuelve con el primer resultado', () => {
  const act = new Actividad();
  act.procesar(eventosDeLinea(L.agente('s', 'toolu_b', 'general-purpose')));
  const r = act.procesar(eventosDeLinea(L.resultado('s', 'toolu_b', { status: 'async_launched' })));
  assert.strictEqual(r.length, 0);
  assert.strictEqual(act.foto().agentes.length, 1);
  // Cuando su meta.json dice finished, vuelve.
  act.agentes.get('toolu_b').metaPath = 'x.meta.json';
  const v = act.vencer(Date.now(), () => true);
  assert.deepStrictEqual(v.map((x) => x.clave), ['agenteVuelve']);
});

prueba('ignora eventos viejos (al abrir VS Code)', () => {
  const act = new Actividad();
  const viejo = L.prompt('s');
  viejo.timestamp = new Date(Date.now() - 5 * 60000).toISOString();
  assert.strictEqual(act.procesar(eventosDeLinea(viejo)).length, 0);
  assert.strictEqual(act.foto().trabajando, false);
});

prueba('si se queda callado, deja de trabajar', () => {
  const act = new Actividad();
  act.procesar(eventosDeLinea(L.herramienta('s', 'Bash')));
  act.vencer(Date.now() + 2 * 60000, () => false);
  assert.strictEqual(act.foto().trabajando, false);
});

prueba('un error de herramienta da una reacción (sin repetir)', () => {
  const act = new Actividad();
  act.procesar(eventosDeLinea(L.herramienta('s', 'Bash', 'toolu_e')));
  const r1 = act.procesar(eventosDeLinea(L.resultado('s', 'toolu_e', { error: true })));
  const r2 = act.procesar(eventosDeLinea(L.resultado('s', 'toolu_e', { error: true })));
  assert.deepStrictEqual(r1.map((x) => x.clave), ['error']);
  assert.strictEqual(r2.length, 0);
});

prueba('el lector conecta el archivo del subagente con su mini', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gotchi-act-'));
  const proy = path.join(base, 'projects', 'p');
  const sesion = path.join(proy, 'sesion1.jsonl');
  const sub = path.join(proy, 'sesion1', 'subagents');
  fs.mkdirSync(sub, { recursive: true });
  fs.writeFileSync(sesion, '');
  const lector = new LectorTokens();
  lector.leer(base, true); // primera pasada: arranca desde el final

  fs.appendFileSync(sesion, JSON.stringify(L.agente('sesion1', 'toolu_z', 'Explore')) + '\n');
  fs.writeFileSync(path.join(sub, 'agent-abc.meta.json'), JSON.stringify({ agentType: 'Explore', description: 'Buscar', toolUseId: 'toolu_z' }));
  fs.writeFileSync(path.join(sub, 'agent-abc.jsonl'), JSON.stringify(L.herramienta('sesion1', 'Glob')) + '\n');

  const act = new Actividad();
  const uso = lector.leer(base, false); // lectura rápida: encuentra el subagente solo
  act.procesar(uso.eventos);
  const f = act.foto();
  assert.strictEqual(f.agentes.length, 1, 'un solo mini, no dos');
  assert.strictEqual(f.agentes[0].id, 'toolu_z');
  assert.strictEqual(f.agentes[0].herramienta, 'Glob');
  fs.rmSync(base, { recursive: true, force: true });
});

console.log(`\n${ok} pruebas OK`);
