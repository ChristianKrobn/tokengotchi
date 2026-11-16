// Genera el ícono (images/icon.png) y las capturas del README (images/*.png)
// dibujando la vista real de la mascota con un VS Code simulado y Chrome sin ventana.
// Uso: node scripts/capturas.js            (Chrome o Edge instalados)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const raiz = path.join(__dirname, '..');
const salida = path.join(raiz, 'images');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tokengotchi-capturas-'));
fs.mkdirSync(salida, { recursive: true });

function navegador() {
  const candidatos = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].filter(Boolean);
  const c = candidatos.find((p) => fs.existsSync(p));
  if (!c) throw new Error('No encontré Chrome ni Edge (podés indicar la ruta con la variable CHROME).');
  return c;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Abre Chrome sin ventana y lo maneja por el DevTools Protocol: así se puede fijar
// el ancho exacto del panel (el modo --screenshot no baja de ~500 px).
async function abrirChrome() {
  const perfil = path.join(tmp, "perfil");
  fs.mkdirSync(perfil, { recursive: true });
  const proc = spawn(navegador(), ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=0",
    `--user-data-dir=${perfil}`, "--window-size=900,1400", "about:blank"], { stdio: "ignore" });
  const puertoArchivo = path.join(perfil, "DevToolsActivePort");
  for (let i = 0; i < 150 && !fs.existsSync(puertoArchivo); i++) await espera(100);
  const puerto = fs.readFileSync(puertoArchivo, "utf8").split(/\r?\n/)[0].trim();
  const lista = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
  const ws = new WebSocket(lista.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const pendientes = new Map();
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pendientes.has(m.id)) { pendientes.get(m.id)(m.result || {}); pendientes.delete(m.id); }
  });
  const cdp = (method, params = {}) => new Promise((res) => { const id = ++n; pendientes.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  return { cdp, cerrar: () => { ws.close(); proc.kill(); } };
}

// Captura una página a un ancho fijo; el alto se ajusta al contenido.
async function foto(chrome, html, archivo, ancho, { escala = 2, transparente = false, alto = 0 } = {}) {
  const pagina = path.join(tmp, path.basename(archivo, ".png") + ".html");
  fs.writeFileSync(pagina, html);
  const { cdp } = chrome;
  await cdp("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto || 300, deviceScaleFactor: escala, mobile: false });
  await cdp("Emulation.setDefaultBackgroundColorOverride", transparente ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  await cdp("Page.navigate", { url: pathToFileURL(pagina).href });
  await espera(2600); // animaciones de entrada de los minis y del globo
  if (!alto) {
    const met = await cdp("Page.getLayoutMetrics");
    const h = Math.ceil((met.cssContentSize || met.contentSize).height);
    await cdp("Emulation.setDeviceMetricsOverride", { width: ancho, height: h, deviceScaleFactor: escala, mobile: false });
    await espera(300);
  }
  const r = await cdp("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(archivo, Buffer.from(r.data, "base64"));
  console.log("✔", path.relative(raiz, archivo));
}

// ---- VS Code simulado para usar la clase Mascota real ----
const Module = require('module');
const cargar = Module._load;
const ajustes = { idioma: 'es', modo: 'tokens', consultarUsageCadaMin: 0, carpetaClaude: tmp };
const enviados = [];
const vscode = {
  env: { language: 'es' },
  StatusBarAlignment: { Right: 2 }, ConfigurationTarget: { Global: 1 },
  Uri: { joinPath: (...p) => ({ p: path.join(...p.map((x) => x.p || x)) }) },
  window: { createStatusBarItem: () => ({ show() {}, text: '', tooltip: '' }), state: { focused: false }, setStatusBarMessage() {}, showInformationMessage: () => Promise.resolve(), showWarningMessage: () => Promise.resolve() },
  workspace: { getConfiguration: () => ({ get: (k, d) => (k in ajustes ? ajustes[k] : d), update: async () => {} }), onDidChangeConfiguration: () => ({ dispose() {} }) },
  commands: { executeCommand() {} },
};
Module._load = function (p, ...r) { return p === 'vscode' ? vscode : cargar.call(this, p, ...r); };
const { Mascota, estadoNuevo } = require(path.join(raiz, 'extension.js'))._interno;
const ctx = { subscriptions: [], extensionUri: { p: raiz }, globalState: { get: () => undefined, update() {} } };
const m = new Mascota(ctx);
const webview = { cspSource: '', asWebviewUri: (u) => pathToFileURL(u.p).href, postMessage: (x) => enviados.push(x) };
m.vista = { webview, visible: true };
m.media = { p: path.join(raiz, 'media') };

// Colores del tema oscuro de VS Code (Dark Modern), para que se vea como en el editor.
const TEMA = `:root{--vscode-font-family:"Segoe UI",system-ui,sans-serif;--vscode-font-size:13px;--vscode-foreground:#cccccc;
--vscode-descriptionForeground:#9d9d9d;--vscode-button-secondaryBackground:#313131;--vscode-button-secondaryForeground:#cccccc;
--vscode-button-secondaryHoverBackground:#3c3c3c;--vscode-button-border:#ffffff12;--vscode-input-background:#313131;
--vscode-widget-border:#313131;--vscode-focusBorder:#0078d4;--vscode-menu-background:#1f1f1f;--vscode-menu-foreground:#cccccc;
--vscode-menu-border:#454545;--vscode-menu-selectionBackground:#0078d4;--vscode-dropdown-background:#313131;
--vscode-dropdown-foreground:#cccccc;--vscode-dropdown-border:#3c3c3c;--vscode-errorForeground:#f85149}
html,body{background:#181818}`;

function escena({ idioma, estado, limites, actividad, reaccion, menu }) {
  ajustes.idioma = idioma;
  m.cargarIdioma();
  m.estado = Object.assign(estadoNuevo(), estado);
  m.limites = limites || null;
  enviados.length = 0;
  m.refrescar();
  const msgEstado = enviados.find((x) => x.tipo === 'estado');
  let html = m.html(webview, m.media)
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    .replace('</head>', `<style>${TEMA}</style></head>`);
  const mensajes = [msgEstado];
  if (actividad) mensajes.push({ tipo: 'actividad', ...actividad });
  const guion = `<script>
window.acquireVsCodeApi = () => ({ postMessage() {} });
window.addEventListener('load', () => {
  const msgs = ${JSON.stringify(mensajes)};
  for (const x of msgs) window.postMessage(x, '*');
  ${reaccion ? `setTimeout(() => window.postMessage(${JSON.stringify({ tipo: 'reaccion', anim: 'nada', ...reaccion })}, '*'), 300);` : ''}
  ${menu ? `setTimeout(() => document.getElementById('btn-menu').click(), 300);` : ''}
});
</script>`;
  html = html.replace(/<script nonce="[^"]+" src=/, guion + '<script src=');
  return html;
}

async function principal() {
const chrome = await abrirChrome();
const ahora = Date.now();
const enHoras = (h) => Math.floor((ahora + h * 3600e3) / 1000);

// 1) Trabajando con minis (español)
await foto(chrome, escena({
  idioma: 'es',
  estado: { galletas: 46, saciedad: 74, felicidad: 81, energia: 58, limpieza: 79, nacimiento: ahora - 3 * 86400e3, tokensHoy: 1840000 },
  limites: { cinco: { pct: 42, resetsAt: enHoras(2.5) }, semana: { pct: 18, resetsAt: enHoras(70) }, actualizado: ahora },
  actividad: { trabajando: true, herramienta: 'Edit', sesiones: 1, agentes: [
    { id: 'a', tipo: 'Explore', descripcion: 'Buscar TODOs', herramienta: 'Grep', pasos: 3 },
    { id: 'b', tipo: 'general-purpose', descripcion: 'Traducir a inglés', herramienta: 'Write', pasos: 1 },
    { id: 'c', tipo: 'Explore', descripcion: 'Contar líneas', herramienta: 'Glob', pasos: 2 },
  ] },
  reaccion: { msg: '¡Mandé a un mini Explore a investigar! 🏃' },
}), path.join(salida, 'trabajando.png'), 320);

// 2) Tranquilo, en inglés, con límites
await foto(chrome, escena({
  idioma: 'en',
  estado: { galletas: 12, saciedad: 88, felicidad: 92, energia: 85, limpieza: 64, nacimiento: ahora - 26 * 3600e3, tokensHoy: 420000 },
  limites: { cinco: { pct: 67, resetsAt: enHoras(1.2) }, semana: { pct: 31, resetsAt: enHoras(90) }, actualizado: ahora },
  reaccion: { msg: 'Yum! Crunchy and tasty 🍪' },
}), path.join(salida, 'mascota.png'), 320);

// 3) Menú abierto, en japonés
await foto(chrome, escena({
  idioma: 'ja',
  estado: { galletas: 104, saciedad: 70, felicidad: 77, energia: 90, limpieza: 95, nacimiento: ahora - 9 * 86400e3, tokensHoy: 2600000 },
  limites: { cinco: { pct: 12, resetsAt: enHoras(4) }, semana: { pct: 44, resetsAt: enHoras(40) }, actualizado: ahora },
  menu: true,
}), path.join(salida, 'menu.png'), 320);

// Ícono del Marketplace (128×128): la mascota sola, sobre fondo transparente.
const rayos = Array.from({ length: 10 }, (_, i) => {
  const largo = i % 2 ? 20 : 28;
  return `<rect x="94" y="${112 - 56 - largo + 12}" width="12" height="${largo + 14}" rx="6" fill="#d97757" transform="rotate(${i * 36} 100 112)"/>`;
}).join('');
const icono = `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block}</style></head><body>
<svg width="128" height="128" viewBox="10 22 180 180" xmlns="http://www.w3.org/2000/svg">
${rayos}<circle cx="100" cy="112" r="56" fill="#d97757"/>
<ellipse cx="72" cy="128" rx="9" ry="5" fill="#e0567a" opacity=".35"/><ellipse cx="128" cy="128" rx="9" ry="5" fill="#e0567a" opacity=".35"/>
<ellipse cx="82" cy="104" rx="8" ry="10" fill="#2b1810"/><ellipse cx="118" cy="104" rx="8" ry="10" fill="#2b1810"/>
<circle cx="85" cy="100" r="3" fill="#fff"/><circle cx="121" cy="100" r="3" fill="#fff"/>
<path d="M88 130 q12 10 24 0" fill="none" stroke="#2b1810" stroke-width="4.5" stroke-linecap="round"/>
<circle cx="146" cy="160" r="17" fill="#c98a4b" stroke="#a96d36" stroke-width="3"/>
<circle cx="140" cy="154" r="3" fill="#5a3220"/><circle cx="151" cy="157" r="3" fill="#5a3220"/><circle cx="144" cy="166" r="3" fill="#5a3220"/>
</svg></body></html>`;
await foto(chrome, icono, path.join(salida, 'icon.png'), 128, { escala: 1, transparente: true, alto: 128 });

chrome.cerrar();
ctx.subscriptions.forEach((x) => x.dispose && x.dispose());
await espera(500);
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Chrome todavía suelta archivos */ }
process.exit(0);
}

principal().catch((e) => { console.error(e); process.exit(1); });
