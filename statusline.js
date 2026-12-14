#!/usr/bin/env node
// Barra de estado de Claude Code para el Tokengotchi.
// Claude Code le pasa por stdin un JSON con rate_limits (Pro/Max/Ultra).
// Este script:
//   1. guarda los porcentajes de la sesión de 5 h y de la semana en
//      ~/.claude/tokengotchi/limites.json, que lee la extensión de VS Code;
//   2. imprime una línea con la mascota y los límites.
// Configuración en ~/.claude/settings.json:
//   "statusLine": { "type": "command", "command": "node \"<ruta>/statusline.js\"" }
const fs = require('fs');
const path = require('path');
const os = require('os');

const base = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const dir = path.join(base, 'tokengotchi');
const ARCHIVO_LIMITES = path.join(dir, 'limites.json');
const ARCHIVO_MASCOTA = path.join(dir, 'mascota.json');
// Lo último que mandó cada sesión, para saber si su dato de cuota es nuevo.
const ARCHIVO_SESIONES = path.join(dir, 'barra-sesiones.json');
const MAX_SESIONES = 20;

function leerJson(archivo) {
  try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch { return null; }
}

function escribirJson(archivo, datos) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const tmp = archivo + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(datos));
  try { fs.renameSync(tmp, archivo); } catch (err) { try { fs.unlinkSync(tmp); } catch { /* ya no está */ } throw err; }
}

function vigente(ventana, ahoraSeg) {
  return ventana && typeof ventana.used_percentage === 'number' &&
    (!ventana.resets_at || ventana.resets_at > ahoraSeg);
}

// Combina lo nuevo con lo anterior: una ventana puede faltar en un llamado
// (al empezar la sesión, o porque ya se renovó).
function combinar(nuevos, previos, ahoraSeg) {
  const res = {};
  for (const clave of ['five_hour', 'seven_day']) {
    const n = nuevos && nuevos[clave];
    const p = previos && previos[clave];
    if (n && typeof n.used_percentage === 'number') res[clave] = { used_percentage: n.used_percentage, resets_at: n.resets_at || null };
    else if (vigente(p, ahoraSeg)) res[clave] = p;
    else res[clave] = null;
  }
  return res;
}

const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function hora(seg, conDia) {
  if (!seg) return '';
  const d = new Date(seg * 1000);
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return conDia ? `${DIAS[d.getDay()]} ${hm}` : hm;
}

// La extensión deja en mascota.json el nombre, la cara y los textos en el idioma elegido.
function linea(limites, mascota, ahoraSeg) {
  const textos = (mascota && mascota.textos) || {};
  const renueva = (h) => String(textos.renueva || 'resets {h}').replace('{h}', h);
  const dias = Array.isArray(textos.dias) && textos.dias.length === 7 ? textos.dias : DIAS;
  const horaDia = (seg) => {
    const d = new Date(seg * 1000);
    return `${dias[d.getDay()]} ${hora(seg)}`;
  };
  const partes = [];
  if (mascota && mascota.nombre) partes.push(`🍪 ${mascota.nombre} ${mascota.icono || ''}`.trim());
  else partes.push('🍪 Tokengotchi');
  const c = limites.five_hour, s = limites.seven_day;
  if (vigente(c, ahoraSeg)) partes.push(`5h ${Math.round(c.used_percentage)}%` + (c.resets_at ? ` (${renueva(hora(c.resets_at))})` : ''));
  if (vigente(s, ahoraSeg)) partes.push(`${textos.semana || 'week'} ${Math.round(s.used_percentage)}%` + (s.resets_at ? ` (${horaDia(s.resets_at)})` : ''));
  return partes.join(' · ');
}

function procesar(texto, ahoraSeg = Math.floor(Date.now() / 1000)) {
  let datos = {};
  // Algunas consolas de Windows agregan una marca BOM al principio.
  const limpio = String(texto || '').replace(/^﻿/, '').trim();
  try { datos = JSON.parse(limpio || '{}'); } catch { /* entrada vacía o rota */ }
  const previos = leerJson(ARCHIVO_LIMITES);
  // Cada sesión repite el último % que vio aunque esté quieta. Si no cambió desde su llamado
  // anterior, manda lo guardado, que puede ser más nuevo (lo trajo otra sesión).
  // Idea y arreglo de un colaborador (parche CCito).
  const sesiones = leerJson(ARCHIVO_SESIONES) || {};
  const sid = String(datos.session_id || '');
  const firma = datos.rate_limits ? JSON.stringify(datos.rate_limits) : '';
  const nuevo = !!firma && sesiones[sid] !== firma;
  const limites = nuevo ? combinar(datos.rate_limits, previos, ahoraSeg) : combinar(previos, datos.rate_limits, ahoraSeg);
  if (nuevo) {
    try {
      escribirJson(ARCHIVO_LIMITES, { ...limites, actualizado: Date.now() });
      delete sesiones[sid];
      sesiones[sid] = firma; // queda al final: las más viejas se borran primero
      const claves = Object.keys(sesiones);
      for (const k of claves.slice(0, Math.max(0, claves.length - MAX_SESIONES))) delete sesiones[k];
      escribirJson(ARCHIVO_SESIONES, sesiones);
    } catch { /* sin permiso: solo mostrar */ }
  }
  return linea(limites, leerJson(ARCHIVO_MASCOTA), ahoraSeg);
}

if (require.main === module) {
  let entrada = '';
  let listo = false;
  const terminar = () => {
    if (listo) return;
    listo = true;
    process.stdout.write(procesar(entrada) + '\n');
  };
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (entrada += c));
  process.stdin.on('end', terminar);
  setTimeout(terminar, 1500).unref();
}

module.exports = { combinar, linea, procesar, ARCHIVO_LIMITES, ARCHIVO_MASCOTA };
