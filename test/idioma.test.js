// Pruebas de los idiomas: elegir el idioma, frases con marcadores y que la
// lógica devuelva claves que existen en todos los archivos.
const Module = require('module');
const cargarOriginal = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === 'vscode') return {};
  return cargarOriginal.call(this, pedido, ...resto);
};
const assert = require('assert');
const { Traductor, resolver, disponibles, IDIOMAS } = require('../idioma.js');
const { estadoNuevo, hacer, ETAPAS, aplicarTokens } = require('../extension.js')._interno;

let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('✔', nombre); };

prueba('están los 6 idiomas', () => {
  assert.deepStrictEqual(disponibles().map((i) => i.codigo), IDIOMAS);
});

prueba('"auto" sigue al idioma de VS Code', () => {
  assert.strictEqual(resolver('auto', 'es-419'), 'es');
  assert.strictEqual(resolver('auto', 'pt-br'), 'pt-br');
  assert.strictEqual(resolver('auto', 'pt'), 'pt-br');
  assert.strictEqual(resolver('auto', 'zh-tw'), 'zh-cn');
  assert.strictEqual(resolver('auto', 'ja'), 'ja');
  assert.strictEqual(resolver('auto', 'de'), 'en', 'un idioma sin traducción usa inglés');
  assert.strictEqual(resolver('fr', 'ja'), 'fr', 'el ajuste manda');
});

prueba('rellena los marcadores', () => {
  const en = new Traductor('en');
  assert.match(en.frase('crecer', { etapa: 'Spark' }), /Spark/);
  assert.strictEqual(new Traductor('es').t('ui.datos.proximaEn', { etapa: 'Chispa', n: 3 }), 'Chispa en 3 🍪');
});

prueba('las frases que usa la lógica existen en todos los idiomas', () => {
  const frases = new Set(['durmiendo', 'lleno', 'galleta', 'cansado', 'jugar', 'dormir', 'despertar', 'yaLimpio', 'limpiar', 'mimo', 'guardar', 'crecer',
    'despertado', 'agotado', 'laburo', 'llamado', 'prompt', 'agenteSale', 'agenteVuelve', 'agenteFalla', 'agentePerdido', 'error', 'fin', 'finPesado',
    'renovado', 'panico', 'estres', 'consulta', 'nacer', 'idioma']);
  // Además, las que salen de verdad de hacer() y aplicarTokens().
  for (const a of ['galleta', 'jugar', 'dormir', 'limpiar', 'mimo', 'guardar']) frases.add(hacer(estadoNuevo(), a).frase);
  frases.add(aplicarTokens(estadoNuevo(), { esfuerzo: 200000, crudos: 1 }, 40000).frase);
  for (const codigo of IDIOMAS) {
    const tr = new Traductor(codigo);
    for (const f of frases) assert.ok(tr.frase(f, { n: 1, p: 1, tipo: 'x', etapa: 'y', c: 1, s: 1 }), `${codigo}: falta frases.${f}`);
    for (const et of ETAPAS) assert.notStrictEqual(tr.t(`etapas.${et.id}`), `etapas.${et.id}`, `${codigo}: falta etapas.${et.id}`);
  }
});

prueba('si falta algo en una traducción, usa el español', () => {
  const tr = new Traductor('xx');
  assert.strictEqual(tr.codigo, 'es');
  assert.strictEqual(tr.t('etapas.bebe'), 'Bitmon');
});

console.log(`\n${ok} pruebas OK`);
