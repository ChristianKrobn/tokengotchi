// Consulta los límites reales ejecutando `claude -p /usage`.
// /usage es un comando local de Claude Code: no le pregunta nada al modelo,
// así que no gasta tokens. Su salida se ve así:
//   Current session: 12% used · resets Nov 16, 12:29am (America/Buenos_Aires)
//   Current week (all models): 2% used · resets Nov 22, 12:59pm (America/Buenos_Aires)
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MESES = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

// "Nov 16, 12:29am" o "Nov 22, 1pm" -> segundos Unix (hora local de esta máquina).
// No trae año: se toma el actual y, si quedó en el pasado, el siguiente.
function parsearFecha(texto, ahora = new Date()) {
  const m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(texto);
  if (!m) return null;
  const mes = MESES[m[1].toLowerCase()];
  if (mes === undefined) return null;
  let h = parseInt(m[3], 10) % 12;
  if (m[5] && m[5].toLowerCase() === 'pm') h += 12;
  if (!m[5]) h = parseInt(m[3], 10);
  const min = m[4] ? parseInt(m[4], 10) : 0;
  let d = new Date(ahora.getFullYear(), mes, parseInt(m[2], 10), h, min);
  if (d.getTime() < ahora.getTime() - 24 * 3600 * 1000) d = new Date(ahora.getFullYear() + 1, mes, parseInt(m[2], 10), h, min);
  return Math.floor(d.getTime() / 1000);
}

function parsearUsage(texto, ahora = new Date()) {
  const ventana = (re) => {
    const m = re.exec(texto);
    if (!m) return null;
    return { used_percentage: parseFloat(m[1]), resets_at: m[2] ? parsearFecha(m[2], ahora) : null };
  };
  const res = {
    // Tolera texto extra antes de los dos puntos ("Current session (5h):") y que falte "used".
    five_hour: ventana(/Current session[^:\n]*:\s*([\d.]+)\s*%(?:\s*used)?(?:\s*[·•|,-]\s*resets\s+([^(\n]+))?/i),
    // Primero la semana de todos los modelos; si no está, la primera "Current week" que aparezca.
    seven_day: ventana(/Current week \(all models\)[^:\n]*:\s*([\d.]+)\s*%(?:\s*used)?(?:\s*[·•|,-]\s*resets\s+([^(\n]+))?/i)
      || ventana(/Current week[^:\n]*:\s*([\d.]+)\s*%(?:\s*used)?(?:\s*[·•|,-]\s*resets\s+([^(\n]+))?/i),
  };
  return res.five_hour || res.seven_day ? res : null;
}

function rutaClaude(configurada) {
  if (configurada) return configurada;
  const local = path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
  return fs.existsSync(local) ? local : 'claude';
}

// Ejecuta /usage y guarda el resultado en limites.json (el mismo archivo que la
// barra de estado). Devuelve una promesa con { five_hour, seven_day } o un error.
function consultarUsage(base, configurada) {
  return new Promise((resolve, reject) => {
    const exe = rutaClaude(configurada);
    const opciones = {
      timeout: 60000,
      cwd: os.homedir(),
      windowsHide: true,
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
      shell: process.platform === 'win32' && !/\.exe$/i.test(exe),
    };
    // --no-session-persistence: que cada consulta no deje un archivo de sesión.
    execFile(exe, ['-p', '--no-session-persistence', '/usage'], opciones, (err, stdout, stderr) => {
      const datos = parsearUsage(String(stdout || ''));
      if (!datos) {
        // codigo: "sinClaude" | "sinDatos" | "otro" (la extensión lo traduce).
        const codigo = err && err.code === 'ENOENT' ? 'sinClaude' : err ? 'otro' : 'sinDatos';
        const e = new Error(err ? err.message : '/usage: no percentages in output');
        e.codigo = codigo;
        e.detalle = stderr ? String(stderr).trim().slice(0, 200) : '';
        return reject(e);
      }
      try {
        const dir = path.join(base, 'tokengotchi');
        fs.mkdirSync(dir, { recursive: true });
        const archivo = path.join(dir, 'limites.json');
        const tmp = archivo + '.usage.tmp';
        fs.writeFileSync(tmp, JSON.stringify({ ...datos, actualizado: Date.now(), origen: 'usage' }));
        fs.renameSync(tmp, archivo);
      } catch (e) { return reject(e); }
      resolve(datos);
    });
  });
}

module.exports = { consultarUsage, parsearUsage, parsearFecha, rutaClaude };
