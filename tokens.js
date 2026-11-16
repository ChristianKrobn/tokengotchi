// Lee el uso de tokens de Claude Code desde sus transcripciones locales
// (~/.claude/projects/**/*.jsonl). Solo mira los números de "usage" de cada
// respuesta; no guarda ni manda a ningún lado el contenido de las conversaciones.
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIAS_ACTIVO = 7;           // ignora archivos sin cambios hace más de una semana
const MAX_LECTURA = 20 * 1024 * 1024; // como mucho 20 MB por archivo y por pasada
const MAX_VISTOS = 5000;

function carpetaBase(configurada) {
  return configurada || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

function listarJsonl(dir, prof = 0, out = []) {
  let entradas;
  try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of entradas) {
    const p = path.join(dir, d.name);
    if (d.isDirectory() && prof < 3) listarJsonl(p, prof + 1, out);
    else if (d.isFile() && d.name.endsWith('.jsonl')) out.push(p);
  }
  return out;
}

// "Tokens de esfuerzo": pondera cada tipo parecido a lo que cuesta generarlo.
// Leer caché es barato (x0,1); escribir respuesta es lo más pesado (x5).
function esfuerzo(u) {
  return (u.input_tokens || 0)
    + (u.cache_creation_input_tokens || 0)
    + (u.output_tokens || 0) * 5
    + (u.cache_read_input_tokens || 0) * 0.1;
}

function crudos(u) {
  return (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0)
    + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0);
}

// Suma el uso de las líneas nuevas. Una misma respuesta puede aparecer en varias
// líneas (una por bloque de contenido) con el mismo message.id: se cuenta una vez.
function sumarLineas(texto, vistos) {
  const total = { esfuerzo: 0, crudos: 0, mensajes: 0 };
  for (const linea of texto.split('\n')) {
    if (!linea.includes('"usage"')) continue;
    let o;
    try { o = JSON.parse(linea); } catch { continue; }
    const m = o && o.message;
    if (!m || m.role !== 'assistant' || !m.usage) continue;
    const id = m.id || o.uuid;
    if (id && vistos.has(id)) continue;
    if (id) vistos.add(id);
    total.esfuerzo += esfuerzo(m.usage);
    total.crudos += crudos(m.usage);
    total.mensajes += 1;
  }
  return total;
}

class LectorTokens {
  // guardado: { inicializado, posiciones: { [archivo]: bytesLeidos } }
  constructor(guardado = {}) {
    this.inicializado = !!guardado.inicializado;
    this.posiciones = Object.assign({}, guardado.posiciones);
    this.vistos = new Set();
  }

  exportar() {
    return { inicializado: this.inicializado, posiciones: this.posiciones };
  }

  recordar(id) {
    this.vistos.add(id);
    if (this.vistos.size > MAX_VISTOS) {
      const viejos = [...this.vistos].slice(0, MAX_VISTOS / 2);
      viejos.forEach((v) => this.vistos.delete(v));
    }
  }

  leer(base) {
    const total = { esfuerzo: 0, crudos: 0, mensajes: 0 };
    const archivos = listarJsonl(path.join(base, 'projects'));
    const limite = Date.now() - DIAS_ACTIVO * 24 * 3600 * 1000;
    const presentes = new Set();
    const vistos = { has: (id) => this.vistos.has(id), add: (id) => this.recordar(id) };

    for (const archivo of archivos) {
      let st;
      try { st = fs.statSync(archivo); } catch { continue; }
      if (st.mtimeMs < limite) continue;
      presentes.add(archivo);

      if (!(archivo in this.posiciones)) {
        // La primera vez no se cuenta la historia vieja: arranca desde el final.
        // Los archivos que aparecen después (sesiones nuevas) se leen enteros.
        this.posiciones[archivo] = this.inicializado ? 0 : st.size;
      }
      let desde = this.posiciones[archivo];
      if (st.size < desde) desde = 0; // el archivo se reescribió
      if (st.size === desde) continue;

      const largo = Math.min(st.size - desde, MAX_LECTURA);
      const buf = Buffer.alloc(largo);
      let fd;
      try {
        fd = fs.openSync(archivo, 'r');
        fs.readSync(fd, buf, 0, largo, desde);
      } catch { continue; } finally { if (fd !== undefined) fs.closeSync(fd); }

      // Solo se procesan líneas completas; la última puede estar a medio escribir.
      const corte = buf.lastIndexOf(0x0a);
      if (corte < 0) {
        if (largo === MAX_LECTURA) this.posiciones[archivo] = desde + largo;
        continue;
      }
      const t = sumarLineas(buf.toString('utf8', 0, corte), vistos);
      total.esfuerzo += t.esfuerzo;
      total.crudos += t.crudos;
      total.mensajes += t.mensajes;
      this.posiciones[archivo] = desde + corte + 1;
    }

    for (const archivo of Object.keys(this.posiciones)) {
      if (!presentes.has(archivo)) delete this.posiciones[archivo];
    }
    this.inicializado = true;
    return total;
  }
}

module.exports = { LectorTokens, carpetaBase, sumarLineas, esfuerzo };
