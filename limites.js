// Lee los límites de uso (sesión de 5 h y semana) que deja statusline.js
// en ~/.claude/claudegotchi/limites.json, y escribe mascota.json para que la
// barra de estado de Claude Code muestre el nombre y la cara de la mascota.
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

// '' si el dato es reciente (menos de 15 min); si no, "hace 3 h", "hace 2 d".
function antiguedad(ms) {
  const min = Math.floor(ms / 60000);
  if (min < 15) return '';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
}

function hora(seg, conDia) {
  if (!seg) return '';
  const d = new Date(seg * 1000);
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return conDia ? `${DIAS[d.getDay()]} ${hm}` : hm;
}

// Respaldo: Claude Code guarda en ~/.claude.json (clave cachedUsageUtilization,
// no documentada) una copia de los % que muestra /usage. Se usa solo si es más
// nueva que lo que dejó statusline.js. Se lee únicamente ese pedazo.
let cacheConfig = { archivo: '', mtime: 0, datos: null };
function leerCacheClaude(base) {
  const candidatos = [path.join(base, '.claude.json'), path.join(os.homedir(), '.claude.json')];
  for (const archivo of candidatos) {
    let st;
    try { st = fs.statSync(archivo); } catch { continue; }
    if (cacheConfig.archivo === archivo && cacheConfig.mtime === st.mtimeMs) return cacheConfig.datos;
    let datos = null;
    try {
      const u = JSON.parse(fs.readFileSync(archivo, 'utf8')).cachedUsageUtilization;
      const seg = (iso) => (iso ? Math.floor(Date.parse(iso) / 1000) : null);
      const v = (w) => (w && typeof w.utilization === 'number' ? { used_percentage: w.utilization, resets_at: seg(w.resets_at) } : null);
      if (u && u.utilization) {
        datos = { five_hour: v(u.utilization.five_hour), seven_day: v(u.utilization.seven_day), actualizado: u.fetchedAtMs || st.mtimeMs, origen: 'cache' };
      }
    } catch { /* archivo a medio escribir: se reintenta en el próximo tick */ }
    cacheConfig = { archivo, mtime: st.mtimeMs, datos };
    return datos;
  }
  return null;
}

// Devuelve { cinco, semana, actualizado, origen } con { pct, resetsAt, renueva }
// por ventana, o null si no hay dato. Una ventana ya renovada cuenta como 0 %.
function leerLimites(base, ahora = Date.now(), usarCache = true) {
  let datos = null;
  try {
    datos = JSON.parse(fs.readFileSync(path.join(base, 'claudegotchi', 'limites.json'), 'utf8'));
    datos.origen = datos.origen || 'statusline';
  } catch { /* todavía no corrió la barra de estado */ }
  if (usarCache) {
    const cache = leerCacheClaude(base);
    if (cache && (!datos || (cache.actualizado || 0) > (datos.actualizado || 0))) datos = cache;
  }
  if (!datos) return null;
  const ahoraSeg = ahora / 1000;
  const ventana = (v, conDia) => {
    if (!v || typeof v.used_percentage !== 'number') return null;
    const vencida = v.resets_at && v.resets_at <= ahoraSeg;
    return {
      pct: vencida ? 0 : Math.max(0, Math.min(100, v.used_percentage)),
      resetsAt: vencida ? null : v.resets_at || null,
      renueva: vencida ? 'se renovó' : hora(v.resets_at, conDia),
    };
  };
  const actualizado = datos.actualizado || 0;
  const res = {
    cinco: ventana(datos.five_hour, false),
    semana: ventana(datos.seven_day, true),
    actualizado,
    origen: datos.origen,
    antiguedad: antiguedad(ahora - actualizado),
  };
  return res.cinco || res.semana ? res : null;
}

let ultimoEscrito = '';
function escribirMascota(base, datos) {
  const texto = JSON.stringify(datos);
  if (texto === ultimoEscrito) return;
  try {
    const dir = path.join(base, 'claudegotchi');
    fs.mkdirSync(dir, { recursive: true });
    const archivo = path.join(dir, 'mascota.json');
    const tmp = archivo + '.tmp';
    fs.writeFileSync(tmp, texto);
    fs.renameSync(tmp, archivo);
    ultimoEscrito = texto;
  } catch { /* no es grave: la barra muestra el nombre genérico */ }
}

module.exports = { leerLimites, escribirMascota };
