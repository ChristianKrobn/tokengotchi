// Lee las transcripciones locales de Claude Code (~/.claude/projects/**/*.jsonl):
//  - suma el uso de tokens ("usage") de cada respuesta nueva;
//  - genera eventos de actividad: pedido del usuario, herramienta usada,
//    agente lanzado / devuelto, fin del turno.
// Solo mira tipos de línea, nombres de herramientas y números de uso; no guarda
// ni manda a ningún lado el contenido de las conversaciones.
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIAS_ACTIVO = 7;                 // ignora archivos sin cambios hace más de una semana
const CALIENTE_MS = 10 * 60 * 1000;    // archivos tocados en los últimos 10 min: se leen seguido
const MAX_LECTURA = 20 * 1024 * 1024;  // como mucho 20 MB por archivo y por pasada
const MAX_VISTOS = 5000;
const SEP_SUB = path.sep + 'subagents' + path.sep;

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

// Contexto de un archivo: si es la transcripción de un subagente
// (<sesión>/subagents/agent-<id>.jsonl), qué agente es y qué tool_use lo lanzó.
function contextoArchivo(archivo, cacheMeta) {
  if (!archivo || !archivo.includes(SEP_SUB)) return {};
  const m = /agent-([^\\/]+)\.jsonl$/.exec(archivo);
  if (!m) return {};
  const metaPath = archivo.replace(/\.jsonl$/, '.meta.json');
  let meta = cacheMeta ? cacheMeta.get(archivo) : undefined;
  if (!meta) {
    try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch { meta = null; }
    if (meta && cacheMeta) cacheMeta.set(archivo, meta); // si todavía no existe, se reintenta
  }
  return {
    agentId: m[1],
    toolUseId: (meta && meta.toolUseId) || null,
    agente: (meta && meta.agentType) || null,
    descripcion: (meta && meta.description) || '',
    metaPath,
  };
}

// Eventos de actividad de una línea de transcripción.
function eventosDeLinea(o, ctx = {}) {
  const ev = [];
  const m = o && o.message;
  if (!m) return ev;
  const base = {
    ts: Date.parse(o.timestamp) || Date.now(),
    sesion: o.sessionId || '',
    agentId: ctx.agentId || null,
    agenteDe: ctx.toolUseId || null,
  };
  if (ctx.agentId) {
    base.agente = ctx.agente;
    base.descripcion = ctx.descripcion;
    base.metaPath = ctx.metaPath;
  }
  if (o.type === 'assistant' && Array.isArray(m.content)) {
    for (const b of m.content) {
      if (b.type === 'tool_use') {
        const esAgente = b.name === 'Agent' || b.name === 'Task';
        if (esAgente && !ctx.agentId) {
          const inp = b.input || {};
          ev.push({ ...base, tipo: 'agenteNuevo', toolUseId: b.id, agente: inp.subagent_type || 'general-purpose', descripcion: inp.description || '' });
        } else {
          ev.push({ ...base, tipo: 'herramienta', nombre: b.name });
        }
      } else if (b.type === 'thinking') {
        ev.push({ ...base, tipo: 'pensando' });
      } else if (b.type === 'text' && b.text && b.text.trim()) {
        ev.push({ ...base, tipo: 'escribiendo' });
      }
    }
    if (m.stop_reason === 'end_turn' && !ctx.agentId) ev.push({ ...base, tipo: 'finTurno' });
  } else if (o.type === 'user') {
    const c = m.content;
    if (Array.isArray(c)) {
      let hayResultado = false;
      for (const b of c) {
        if (b.type === 'tool_result') {
          hayResultado = true;
          const estado = o.toolUseResult && typeof o.toolUseResult === 'object' ? o.toolUseResult.status || null : null;
          ev.push({ ...base, tipo: 'resultado', toolUseId: b.tool_use_id, error: !!b.is_error, estado });
        }
      }
      if (!hayResultado && !ctx.agentId && !o.isMeta && c.some((b) => b.type === 'text')) ev.push({ ...base, tipo: 'prompt' });
    } else if (typeof c === 'string' && !ctx.agentId && !o.isMeta && !c.startsWith('<')) {
      ev.push({ ...base, tipo: 'prompt' });
    }
  }
  return ev;
}

// Suma el uso y junta los eventos de las líneas nuevas. Una misma respuesta puede
// aparecer en varias líneas (una por bloque) con el mismo message.id: el uso se
// cuenta una vez, pero los eventos de cada bloque sí se registran.
function sumarLineas(texto, vistos, ctx = {}) {
  const total = { esfuerzo: 0, crudos: 0, mensajes: 0, eventos: [] };
  for (const linea of texto.split('\n')) {
    if (!linea.includes('"message"')) continue;
    let o;
    try { o = JSON.parse(linea); } catch { continue; }
    const m = o && o.message;
    if (!m) continue;
    total.eventos.push(...eventosDeLinea(o, ctx));
    if (m.role !== 'assistant' || !m.usage) continue;
    const id = m.id || o.uuid;
    if (id && vistos.has(id)) continue;
    if (id) vistos.add(id);
    const ef = esfuerzo(m.usage), cr = crudos(m.usage);
    total.esfuerzo += ef;
    total.crudos += cr;
    total.mensajes += 1;
    total.eventos.push({ ts: Date.parse(o.timestamp) || Date.now(), sesion: o.sessionId || '', agentId: ctx.agentId || null, tipo: 'tokens', esfuerzo: ef, crudos: cr });
  }
  return total;
}

class LectorTokens {
  // guardado: { inicializado, posiciones: { [archivo]: bytesLeidos } }
  constructor(guardado = {}) {
    this.inicializado = !!guardado.inicializado;
    this.posiciones = Object.assign({}, guardado.posiciones);
    this.vistos = new Set();
    this.meta = new Map();
    this.calientes = null;      // archivos activos, para las lecturas rápidas
    this.nuevos = new Set();    // avisados por fs.watch
    this.vigia = null;
  }

  exportar() {
    return { inicializado: this.inicializado, posiciones: this.posiciones };
  }

  // Avisa al instante cuando aparece o cambia una transcripción (best-effort).
  vigilar(base, alCambiar) {
    this.cerrar();
    const dir = path.join(base, 'projects');
    try {
      this.vigia = fs.watch(dir, { recursive: true }, (_ev, nombre) => {
        if (!nombre || !String(nombre).endsWith('.jsonl')) return;
        this.nuevos.add(path.join(dir, String(nombre)));
        if (alCambiar) alCambiar();
      });
      this.vigia.on('error', () => this.cerrar());
    } catch { this.vigia = null; }
  }

  cerrar() {
    if (this.vigia) { try { this.vigia.close(); } catch { /* ya cerrado */ } }
    this.vigia = null;
  }

  recordar(id) {
    this.vistos.add(id);
    if (this.vistos.size > MAX_VISTOS) {
      const viejos = [...this.vistos].slice(0, MAX_VISTOS / 2);
      viejos.forEach((v) => this.vistos.delete(v));
    }
  }

  // completo = true: recorre todas las transcripciones (lento, cada ~20 s).
  // completo = false: solo las activas y sus subagentes (rápido, cada ~1,5 s).
  leer(base, completo = true) {
    const total = { esfuerzo: 0, crudos: 0, mensajes: 0, eventos: [] };
    const ahora = Date.now();
    const limite = ahora - DIAS_ACTIVO * 24 * 3600 * 1000;
    const vistos = { has: (id) => this.vistos.has(id), add: (id) => this.recordar(id) };

    let archivos;
    if (completo || !this.calientes) {
      archivos = listarJsonl(path.join(base, 'projects'));
      this.nuevos.clear();
    } else {
      const set = new Set([...this.calientes, ...this.nuevos]);
      this.nuevos.clear();
      for (const f of [...set]) {
        if (f.includes(SEP_SUB)) continue;
        // Los subagentes de una sesión activa pueden aparecer en cualquier momento.
        for (const g of listarJsonl(path.join(f.replace(/\.jsonl$/, ''), 'subagents'), 3)) set.add(g);
      }
      archivos = [...set];
    }

    const presentes = new Set();
    const calientes = [];
    for (const archivo of archivos) {
      let st;
      try { st = fs.statSync(archivo); } catch { continue; }
      if (st.mtimeMs < limite) continue;
      presentes.add(archivo);
      if (st.mtimeMs > ahora - CALIENTE_MS) calientes.push(archivo);

      if (!(archivo in this.posiciones)) {
        // La primera vez no se cuenta la historia vieja: arranca desde el final.
        // Los archivos que aparecen después (sesiones y agentes nuevos) se leen enteros.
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
      const t = sumarLineas(buf.toString('utf8', 0, corte), vistos, contextoArchivo(archivo, this.meta));
      total.esfuerzo += t.esfuerzo;
      total.crudos += t.crudos;
      total.mensajes += t.mensajes;
      total.eventos.push(...t.eventos);
      this.posiciones[archivo] = desde + corte + 1;
    }

    if (completo) {
      for (const archivo of Object.keys(this.posiciones)) {
        if (!presentes.has(archivo)) delete this.posiciones[archivo];
      }
    }
    this.calientes = calientes; // los que se enfrían salen; la pasada completa los vuelve a ver
    this.inicializado = true;
    total.eventos.sort((a, b) => a.ts - b.ts);
    return total;
  }
}

module.exports = { LectorTokens, carpetaBase, sumarLineas, esfuerzo, eventosDeLinea, contextoArchivo };
