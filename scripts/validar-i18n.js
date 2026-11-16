// Compara una traducción con el español (i18n/es.json y package.nls.es.json).
// Uso: node scripts/validar-i18n.js <codigo>   (ej.: en, zh-cn, pt-br, fr, ja)
//      node scripts/validar-i18n.js             (valida todos los que existan)
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const marcadores = (s) => new Set(String(s).match(/\{[a-zA-Z]+\}/g) || []);

function comparar(base, otro, ruta, errores) {
  if (Array.isArray(base)) {
    if (!Array.isArray(otro) || otro.length === 0) return errores.push(`${ruta}: tiene que ser una lista con al menos una frase`);
    // Marcadores que están en todas las frases del español: obligatorios en cada traducción.
    const todos = [...marcadores(base[0])].filter((m) => base.every((b) => marcadores(b).has(m)));
    const permitidos = new Set(base.flatMap((b) => [...marcadores(b)]));
    otro.forEach((frase, i) => {
      if (typeof frase !== 'string' || !frase.trim()) errores.push(`${ruta}[${i}]: frase vacía`);
      for (const m of todos) if (!marcadores(frase).has(m)) errores.push(`${ruta}[${i}]: falta ${m}`);
      for (const m of marcadores(frase)) if (!permitidos.has(m)) errores.push(`${ruta}[${i}]: ${m} no existe en el español`);
    });
    return;
  }
  if (base && typeof base === 'object') {
    if (!otro || typeof otro !== 'object' || Array.isArray(otro)) return errores.push(`${ruta}: tiene que ser un objeto`);
    for (const k of Object.keys(base)) {
      if (!(k in otro)) errores.push(`${ruta}.${k}: falta`);
      else comparar(base[k], otro[k], `${ruta}.${k}`, errores);
    }
    for (const k of Object.keys(otro)) if (!(k in base)) errores.push(`${ruta}.${k}: sobra (no existe en el español)`);
    return;
  }
  if (typeof otro !== 'string' || (String(base).trim() && !otro.trim())) return errores.push(`${ruta}: texto vacío o no es texto`);
  const mb = marcadores(base), mo = marcadores(otro);
  for (const m of mb) if (!mo.has(m)) errores.push(`${ruta}: falta ${m}`);
  for (const m of mo) if (!mb.has(m)) errores.push(`${ruta}: ${m} no existe en el español`);
}

function leer(archivo, errores) {
  try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (e) { errores.push(`${path.basename(archivo)}: ${e.message}`); return null; }
}

function validar(codigo) {
  const errores = [];
  const es = leer(path.join(raiz, 'i18n', 'es.json'), errores);
  const otro = leer(path.join(raiz, 'i18n', `${codigo}.json`), errores);
  if (es && otro) {
    comparar(es, otro, codigo, errores);
    if (otro.meta && otro.meta.codigo !== codigo) errores.push(`${codigo}.meta.codigo: tiene que ser "${codigo}"`);
    if (Array.isArray(otro.dias) && otro.dias.length !== 7) errores.push(`${codigo}.dias: tienen que ser 7 (empezando por domingo)`);
  }
  const nlsEs = leer(path.join(raiz, 'package.nls.es.json'), errores);
  const nls = leer(path.join(raiz, `package.nls.${codigo}.json`), errores);
  if (nlsEs && nls) comparar(nlsEs, nls, `package.nls.${codigo}`, errores);
  return errores;
}

const pedidos = process.argv[2]
  ? [process.argv[2]]
  : fs.readdirSync(path.join(raiz, 'i18n')).filter((f) => f.endsWith('.json') && f !== 'es.json').map((f) => f.replace(/\.json$/, ''));

let mal = 0;
for (const codigo of pedidos) {
  const errores = validar(codigo);
  if (errores.length) { mal++; console.log(`✘ ${codigo}: ${errores.length} problema(s)`); errores.forEach((e) => console.log('   - ' + e)); }
  else console.log(`✔ ${codigo}: OK`);
}
process.exit(mal ? 1 : 0);
