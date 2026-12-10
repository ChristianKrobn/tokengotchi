// Textos en varios idiomas. Los archivos están en i18n/<codigo>.json; el español
// (es.json) es la base: si a una traducción le falta algo, se usa el español.
const fs = require('fs');
const path = require('path');

const IDIOMAS = ['es', 'en', 'zh-cn', 'pt-br', 'fr', 'ja'];
const cache = new Map();

function cargar(codigo) {
  if (cache.has(codigo)) return cache.get(codigo);
  let datos = null;
  try { datos = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', `${codigo}.json`), 'utf8')); } catch { /* no existe */ }
  cache.set(codigo, datos);
  return datos;
}

function olvidar() { cache.clear(); }

function disponibles() {
  return IDIOMAS.filter((c) => cargar(c)).map((c) => ({ codigo: c, nombre: (cargar(c).meta || {}).nombre || c }));
}

// preferido: el ajuste tokengotchi.idioma ("auto" o un código).
// vscodeLang: vscode.env.language ("es", "en", "zh-cn", "pt-br", "es-419"...).
function resolver(preferido, vscodeLang) {
  if (preferido && preferido !== 'auto' && cargar(preferido)) return preferido;
  const l = String(vscodeLang || 'es').toLowerCase();
  if (cargar(l)) return l;
  const corto = l.split('-')[0];
  if (corto === 'zh' && cargar('zh-cn')) return 'zh-cn';
  if (corto === 'pt' && cargar('pt-br')) return 'pt-br';
  if (cargar(corto)) return corto;
  return cargar('en') ? 'en' : 'es';
}

const obtener = (obj, clave) => clave.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const rellenar = (s, vars) => String(s).replace(/\{([a-zA-Z]+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));

// Mezcla profunda: lo de "arriba" pisa a la base.
function fusionar(base, arriba) {
  if (Array.isArray(arriba)) return arriba.length ? arriba : base;
  if (!arriba || typeof arriba !== 'object') return arriba === undefined ? base : arriba;
  const res = Object.assign({}, base);
  for (const k of Object.keys(arriba)) res[k] = fusionar(base ? base[k] : undefined, arriba[k]);
  return res;
}

class Traductor {
  constructor(codigo) {
    this.codigo = cargar(codigo) ? codigo : 'es';
    this.datos = fusionar(cargar('es') || {}, cargar(this.codigo) || {});
  }

  // Texto por clave ("ui.botones.galleta"), con marcadores {n} reemplazados.
  t(clave, vars) {
    let v = obtener(this.datos, clave);
    if (v === undefined) return clave;
    if (Array.isArray(v)) v = v[0];
    return rellenar(v, vars);
  }

  // Una frase al azar de frases.<clave>.
  frase(clave, vars) {
    const lista = obtener(this.datos, `frases.${clave}`);
    if (!Array.isArray(lista) || !lista.length) return '';
    return rellenar(lista[Math.floor(Math.random() * lista.length)], vars);
  }

  // Lo que necesita la vista (se manda una vez, al dibujarla).
  paraVista() {
    const d = this.datos;
    return { codigo: this.codigo, ui: d.ui, herramientas: d.herramientas, animo: d.animo, etapas: d.etapas, dias: d.dias, ocio: d.ocio, quejas: d.quejas };
  }
}

module.exports = { Traductor, resolver, disponibles, olvidar, rellenar, IDIOMAS };
