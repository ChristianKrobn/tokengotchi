// Estado de actividad de Claude Code armado con los eventos de tokens.js:
// qué sesiones están trabajando, con qué herramienta, y qué agentes andan
// sueltos (los "minis"). No depende de VS Code, así que se puede probar solo.
const fs = require('fs');

const VIEJO_MS = 90 * 1000;              // eventos más viejos se ignoran (al abrir VS Code)
const INACTIVO_MS = 90 * 1000;           // sin novedades durante 90 s: dejó de trabajar
const AGENTE_PERDIDO_MS = 10 * 60 * 1000; // un agente sin señales en 10 min se da por perdido
const META_GRACIA_MS = 30 * 1000;

function metaTerminado(metaPath) {
  try { return !!JSON.parse(fs.readFileSync(metaPath, 'utf8')).finished; } catch { return false; }
}

class Actividad {
  constructor() {
    this.sesiones = new Map(); // id -> { inicio, ultimo, herramienta, herramientas, esfuerzo, crudos, agentes }
    this.agentes = new Map();  // toolUseId -> { id, sesion, tipo, descripcion, herramienta, pasos, ultimo, fondo, metaPath }
    this.ultimoError = 0;
    this.cambio = false;
  }

  trabajando() {
    return this.sesiones.size > 0 || this.agentes.size > 0;
  }

  sesion(id, ahora) {
    let s = this.sesiones.get(id);
    if (!s) {
      s = { inicio: ahora, ultimo: ahora, herramienta: '', herramientas: 0, esfuerzo: 0, crudos: 0, agentes: 0 };
      this.sesiones.set(id, s);
      this.cambio = true;
    }
    return s;
  }

  // Devuelve una lista de reacciones { clave, ... } para que la mascota diga algo.
  procesar(eventos, ahora = Date.now()) {
    const reacciones = [];
    for (const ev of eventos) {
      if (ev.tipo === 'tokens') {
        const s = this.sesiones.get(ev.sesion);
        if (s) { s.esfuerzo += ev.esfuerzo; s.crudos += ev.crudos; }
        continue;
      }
      if (ahora - ev.ts > VIEJO_MS) continue;
      if (ev.agentId) { this.actividadAgente(ev, ahora, reacciones); continue; }

      switch (ev.tipo) {
        case 'prompt': {
          const nueva = !this.sesiones.has(ev.sesion);
          const s = this.sesion(ev.sesion, ahora);
          s.ultimo = ahora;
          s.herramienta = '(leyendo)';
          this.cambio = true;
          if (nueva) reacciones.push({ clave: 'prompt' });
          break;
        }
        case 'herramienta':
        case 'pensando':
        case 'escribiendo': {
          const s = this.sesion(ev.sesion, ahora);
          s.ultimo = ahora;
          s.herramienta = ev.tipo === 'herramienta' ? ev.nombre : `(${ev.tipo})`;
          if (ev.tipo === 'herramienta') s.herramientas += 1;
          this.cambio = true;
          break;
        }
        case 'agenteNuevo': {
          const s = this.sesion(ev.sesion, ahora);
          s.ultimo = ahora;
          s.herramienta = 'Agent';
          s.herramientas += 1;
          s.agentes += 1;
          if (!this.agentes.has(ev.toolUseId)) {
            this.agentes.set(ev.toolUseId, {
              id: ev.toolUseId, sesion: ev.sesion, tipo: ev.agente, descripcion: ev.descripcion,
              herramienta: '', pasos: 0, ultimo: ahora, fondo: false, metaPath: null,
            });
            reacciones.push({ clave: 'agenteSale', tipo: ev.agente });
          }
          this.cambio = true;
          break;
        }
        case 'resultado': {
          const s = this.sesiones.get(ev.sesion);
          if (s) s.ultimo = ahora;
          const ag = this.agentes.get(ev.toolUseId);
          if (ag) {
            if (!ev.error && ev.estado && ev.estado !== 'completed') {
              ag.fondo = true; // agente en segundo plano: sigue trabajando
            } else {
              this.agentes.delete(ag.id);
              reacciones.push({ clave: ev.error ? 'agenteFalla' : 'agenteVuelve', tipo: ag.tipo, id: ag.id });
            }
            this.cambio = true;
          } else if (ev.error && ahora - this.ultimoError > 20000) {
            this.ultimoError = ahora;
            reacciones.push({ clave: 'error' });
          }
          break;
        }
        case 'finTurno': {
          const s = this.sesiones.get(ev.sesion);
          if (s) {
            this.sesiones.delete(ev.sesion);
            this.cambio = true;
            reacciones.push({ clave: 'fin', herramientas: s.herramientas, agentes: s.agentes, esfuerzo: s.esfuerzo, crudos: s.crudos, duracion: ahora - s.inicio });
          }
          break;
        }
        default:
      }
    }
    return reacciones;
  }

  actividadAgente(ev, ahora, reacciones) {
    const id = ev.agenteDe || `sub-${ev.agentId}`;
    let ag = this.agentes.get(id);
    if (!ag) {
      // No vimos cuándo lo lanzaron (por ejemplo, VS Code se abrió después): se crea igual.
      ag = { id, sesion: ev.sesion, tipo: ev.agente || 'agente', descripcion: ev.descripcion || '', herramienta: '', pasos: 0, ultimo: ahora, fondo: false, metaPath: null };
      this.agentes.set(id, ag);
      reacciones.push({ clave: 'agenteSale', tipo: ag.tipo });
    }
    ag.ultimo = ahora;
    if (ev.metaPath) ag.metaPath = ev.metaPath;
    if (ev.tipo === 'herramienta') { ag.herramienta = ev.nombre; ag.pasos += 1; }
    else if (ev.tipo === 'pensando' || ev.tipo === 'escribiendo') ag.herramienta = `(${ev.tipo})`;
    const s = this.sesiones.get(ag.sesion);
    if (s) s.ultimo = ahora; // mientras el agente labura, la sesión sigue activa
    this.cambio = true;
  }

  // Cierra lo que quedó colgado: sesiones calladas, agentes terminados o perdidos.
  vencer(ahora = Date.now(), terminado = metaTerminado) {
    const reacciones = [];
    for (const [id, s] of this.sesiones) {
      const esperaAgente = [...this.agentes.values()].some((a) => a.sesion === id && !a.fondo);
      if (!esperaAgente && ahora - s.ultimo > INACTIVO_MS) { this.sesiones.delete(id); this.cambio = true; }
    }
    for (const ag of [...this.agentes.values()]) {
      const perdido = ahora - ag.ultimo > AGENTE_PERDIDO_MS;
      const listo = ag.metaPath && (ag.fondo || ahora - ag.ultimo > META_GRACIA_MS) && terminado(ag.metaPath);
      if (perdido || listo) {
        this.agentes.delete(ag.id);
        this.cambio = true;
        reacciones.push({ clave: listo ? 'agenteVuelve' : 'agentePerdido', tipo: ag.tipo, id: ag.id });
      }
    }
    return reacciones;
  }

  foto() {
    let ultima = null;
    for (const s of this.sesiones.values()) if (!ultima || s.ultimo > ultima.ultimo) ultima = s;
    return {
      trabajando: this.trabajando(),
      herramienta: ultima ? ultima.herramienta : '',
      sesiones: this.sesiones.size,
      agentes: [...this.agentes.values()].map((a) => ({ id: a.id, tipo: a.tipo, descripcion: a.descripcion, herramienta: a.herramienta, pasos: a.pasos })),
    };
  }
}

module.exports = { Actividad, VIEJO_MS, INACTIVO_MS };
