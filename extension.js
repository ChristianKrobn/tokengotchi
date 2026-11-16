// Claudegotchi: mascota virtual estilo tamagotchi para VS Code.
// El estado vive en globalState, así que sigue "viviendo" entre sesiones:
// al volver a abrir VS Code se descuenta el tiempo que pasó (hasta 48 h).
const vscode = require('vscode');
const { LectorTokens, carpetaBase } = require('./tokens');
const { leerLimites, escribirMascota } = require('./limites');
const { consultarUsage } = require('./usage');

const CLAVE = 'claudegotchi.estado';
const CLAVE_LECTOR = 'claudegotchi.lector';
const HORA = 3600 * 1000;
const TICK_MS = 20 * 1000;

// En modo "tokens", el paso del tiempo pesa poco: lo que cansa es el laburo.
const FACTOR_TIEMPO = { tokens: 0.25, tiempo: 1 };

// Cuánto baja cada atributo por cada "punto" de tokens (ver claudegotchi.tokensPorPunto).
const DESGASTE_TOKENS = { energia: 1, saciedad: 0.66, felicidad: 0.5 };

// Cuánto cambia cada indicador por hora (0 a 100).
const RITMO = {
  saciedad: -8,
  felicidad: -5,
  energiaDespierto: -4,
  energiaDormido: +20,
  limpieza: -3,
};

const ETAPAS = [
  { desde: 0, nombre: 'Chispita', escala: 0.62 },
  { desde: 10, nombre: 'Chispa', escala: 0.8 },
  { desde: 40, nombre: 'Claude', escala: 0.95 },
  { desde: 100, nombre: 'Gran Claude', escala: 1.05, corona: true },
];

const FRASES = {
  galleta: [
    '¡Ñam! Crocante y rica 🍪',
    '¿Con chips de chocolate? Sos un genio',
    'Con esto le encuentro el bug a cualquiera',
    'Bueno, si insistís... otra',
    'Galleta recibida, señal 5 barras 📶',
    'Me diste energía para leer otro log',
    'Che, qué buena onda',
  ],
  lleno: ['No me entra más 😵', 'Pará, que exploto', 'Guardala para después'],
  jugar: ['¡Wiii! 🎈', '¡Otra vez, otra vez!', 'Te gané, je', '¡Qué divertido!'],
  cansado: ['Estoy fundido... dejame dormir 😴', 'No me dan las pilas'],
  dormir: ['Buenas noches... 💤', 'Zzz...'],
  despertar: ['¡Buen día! ☀️', 'Ya cargué las pilas'],
  limpiar: ['¡Impecable! ✨', 'Chau migas', 'Qué fresquito'],
  yaLimpio: ['Ya estoy limpito'],
  mimo: ['Jeje ❤️', '¡Cosquillas!', 'Te quiero', '☺️'],
  durmiendo: ['Shh... está durmiendo 💤'],
  guardar: ['¡Bien ahí, guardaste! 💾', 'Me encanta verte programar'],
  crecer: ['¡Crecí! Ahora soy {etapa} 🎉'],
  laburo: ['Uf, {n} tokens de laburo 😮‍💨', 'Cuánto pensé... {n} tokens', 'Me exprimiste: {n} tokens 💦'],
  agotado: ['Ya no doy más... {n} tokens 🥵', 'Necesito una galleta urgente'],
  despertado: ['¡Me despertaste para laburar! 😫'],
  renovado: ['¡Se renovó la sesión! Pilas nuevas ⚡', '¡Sesión nueva, a full! 🔋'],
  estres: ['Ya usaste el {p}% de la sesión... me estoy poniendo nervioso 😬'],
  panico: ['¡{p}% de la sesión! ¡Pánico! 😱', 'Queda poquito de la sesión... 😰'],
};

function formatoTokens(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
  if (n >= 1e3) return Math.round(n / 1e3) + 'k';
  return String(Math.round(n));
}

const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
const limitar = (n) => Math.max(0, Math.min(100, n));

function estadoNuevo() {
  const ahora = Date.now();
  return {
    saciedad: 70,
    felicidad: 70,
    energia: 80,
    limpieza: 100,
    galletas: 0,
    nacimiento: ahora,
    ultimo: ahora,
    durmiendo: false,
    avisos: {},
    tokensHoy: 0,
    tokensTotal: 0,
    diaTokens: new Date().toDateString(),
  };
}

// Descuenta atributos según los tokens que usó Claude Code.
// uso = { esfuerzo, crudos, mensajes } (ver tokens.js). Devuelve una reacción o null.
// presion (0 a 100): el mayor % usado entre la sesión de 5 h y la semana.
// Cuanto más cerca del límite, más tristeza le da cada token.
function aplicarTokens(e, uso, tokensPorPunto, presion = 0) {
  if (!uso || uso.esfuerzo <= 0) return null;
  e.tokensHoy += uso.crudos;
  e.tokensTotal += uso.crudos;
  const puntos = Math.min(60, uso.esfuerzo / Math.max(1000, tokensPorPunto));
  // Trabajar cansado, o cerca del límite, pone más triste.
  const tristeza = DESGASTE_TOKENS.felicidad * (e.energia < 20 ? 2 : 1) * (1 + presion / 100);
  e.energia = limitar(e.energia - puntos * DESGASTE_TOKENS.energia);
  e.saciedad = limitar(e.saciedad - puntos * DESGASTE_TOKENS.saciedad);
  e.felicidad = limitar(e.felicidad - puntos * tristeza);

  const n = formatoTokens(uso.crudos);
  if (e.durmiendo && puntos >= 1) {
    e.durmiendo = false;
    return { msg: azar(FRASES.despertado), anim: 'no' };
  }
  if (e.energia < 15) return { msg: azar(FRASES.agotado).replace('{n}', n), anim: 'agotado' };
  if (puntos >= 3) return { msg: azar(FRASES.laburo).replace('{n}', n), anim: 'agotado' };
  return null;
}

function etapaDe(e) {
  return ETAPAS.filter((et) => e.galletas >= et.desde).pop();
}

function animoDe(e, lim) {
  if (e.durmiendo) return 'Durmiendo';
  const cinco = lim && lim.cinco ? lim.cinco.pct : 0;
  const semana = lim && lim.semana ? lim.semana.pct : 0;
  if (cinco >= 100 || semana >= 100) return 'Sin pilas (límite)';
  if (cinco >= 85 || semana >= 90) return 'En pánico';
  if (cinco >= 60 || semana >= 75) return 'Estresado';
  if (e.saciedad < 25) return 'Con hambre';
  if (e.energia < 20) return 'Con sueño';
  if (e.limpieza < 30) return 'Lleno de migas';
  if (e.felicidad < 30) return 'Triste';
  const promedio = (e.saciedad + e.felicidad + e.energia + e.limpieza) / 4;
  if (promedio > 80) return 'Feliz de la vida';
  return 'Tranqui';
}

// Avanza el reloj de la mascota hasta "ahora".
// factor < 1 hace que el tiempo desgaste menos (modo tokens). Dormir recupera igual.
function avanzar(e, ahora = Date.now(), factor = 1) {
  const h = Math.min(Math.max(0, (ahora - e.ultimo) / HORA), 48);
  const hd = h * factor;
  e.saciedad = limitar(e.saciedad + RITMO.saciedad * hd);
  e.limpieza = limitar(e.limpieza + RITMO.limpieza * hd);
  let tristeza = -RITMO.felicidad;
  if (e.saciedad < 25) tristeza += 5;
  if (e.limpieza < 30) tristeza += 4;
  e.felicidad = limitar(e.felicidad - tristeza * hd);
  e.energia = limitar(e.energia + (e.durmiendo ? RITMO.energiaDormido * h : RITMO.energiaDespierto * hd));
  const hoy = new Date(ahora).toDateString();
  if (e.diaTokens !== hoy) { e.diaTokens = hoy; e.tokensHoy = 0; }
  if (e.durmiendo && e.energia >= 100) e.durmiendo = false; // se despierta solo
  e.ultimo = ahora;
  return e;
}

// Aplica una acción y devuelve la reacción para mostrar.
function hacer(e, accion) {
  const antes = etapaDe(e).nombre;
  let r;
  if (e.durmiendo && accion !== 'dormir' && accion !== 'limpiar') {
    r = { msg: azar(FRASES.durmiendo), anim: 'no' };
  } else {
    switch (accion) {
      case 'galleta':
        if (e.saciedad >= 95) {
          e.felicidad = limitar(e.felicidad - 5);
          r = { msg: azar(FRASES.lleno), anim: 'no' };
        } else {
          e.saciedad = limitar(e.saciedad + 18);
          e.felicidad = limitar(e.felicidad + 6);
          e.limpieza = limitar(e.limpieza - 7);
          e.galletas += 1;
          r = { msg: azar(FRASES.galleta), anim: 'comer' };
        }
        break;
      case 'jugar':
        if (e.energia < 15) {
          r = { msg: azar(FRASES.cansado), anim: 'no' };
        } else {
          e.felicidad = limitar(e.felicidad + 15);
          e.energia = limitar(e.energia - 12);
          e.saciedad = limitar(e.saciedad - 6);
          r = { msg: azar(FRASES.jugar), anim: 'saltar' };
        }
        break;
      case 'dormir':
        e.durmiendo = !e.durmiendo;
        r = e.durmiendo
          ? { msg: azar(FRASES.dormir), anim: 'dormir' }
          : { msg: azar(FRASES.despertar), anim: 'saltar' };
        break;
      case 'limpiar':
        if (e.limpieza >= 90) {
          r = { msg: azar(FRASES.yaLimpio), anim: 'limpiar' };
        } else {
          e.limpieza = 100;
          e.felicidad = limitar(e.felicidad + 3);
          r = { msg: azar(FRASES.limpiar), anim: 'limpiar' };
        }
        break;
      case 'mimo':
        e.felicidad = limitar(e.felicidad + 2);
        r = { msg: azar(FRASES.mimo), anim: 'mimo' };
        break;
      case 'guardar':
        e.felicidad = limitar(e.felicidad + 2);
        r = { msg: azar(FRASES.guardar), anim: 'mimo' };
        break;
      default:
        r = { msg: '', anim: '' };
    }
  }
  const despues = etapaDe(e).nombre;
  if (despues !== antes) {
    r = { msg: FRASES.crecer[0].replace('{etapa}', despues), anim: 'crecer' };
  }
  return r;
}

class Mascota {
  constructor(context) {
    this.context = context;
    this.vista = undefined;
    this.ultimoPremioGuardar = 0;
    this.estado = Object.assign(estadoNuevo(), context.globalState.get(CLAVE) || {});
    this.lector = new LectorTokens(context.globalState.get(CLAVE_LECTOR));
    this.limites = null;
    avanzar(this.estado, Date.now(), this.factorTiempo());
    this.guardar();

    this.barra = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.barra.command = 'claudegotchi.abrir';
    this.barra.show();
    context.subscriptions.push(this.barra);

    const timer = setInterval(() => this.tick(), TICK_MS);
    context.subscriptions.push({ dispose: () => clearInterval(timer) });
    this.actualizarLimites(true);
    this.leerTokens(); // cuenta lo que se usó con VS Code cerrado
    this.consultando = false;
    this.ultimaConsulta = 0;
    setTimeout(() => this.consultarSiToca(), 5000);
    this.guardar();
    this.refrescar();
  }

  config() {
    return vscode.workspace.getConfiguration('claudegotchi');
  }

  factorTiempo() {
    return FACTOR_TIEMPO[this.config().get('modo', 'tokens')] ?? 1;
  }

  guardar() {
    this.context.globalState.update(CLAVE, this.estado);
  }

  leerTokens() {
    const conf = this.config();
    let uso;
    try {
      uso = this.lector.leer(carpetaBase(conf.get('carpetaClaude', '')));
    } catch (err) {
      console.error('Claudegotchi: no pude leer el uso de tokens', err);
      return;
    }
    this.context.globalState.update(CLAVE_LECTOR, this.lector.exportar());
    // En modo "tiempo" se sigue leyendo (para no acumular), pero no afecta.
    if (conf.get('modo', 'tokens') !== 'tokens') return;
    const r = aplicarTokens(this.estado, uso, conf.get('tokensPorPunto', 40000), this.presion());
    if (r) this.mostrar(r, true);
  }

  presion() {
    const l = this.limites;
    return Math.max(l && l.cinco ? l.cinco.pct : 0, l && l.semana ? l.semana.pct : 0);
  }

  base() {
    return carpetaBase(this.config().get('carpetaClaude', ''));
  }

  // Lee los % de la sesión de 5 h y de la semana (los deja statusline.js).
  actualizarLimites(inicial) {
    const antes = this.limites;
    this.limites = leerLimites(this.base());
    const ahora = this.limites;
    if (inicial || !ahora || !ahora.cinco) return;
    const pctAntes = antes && antes.cinco ? antes.cinco.pct : null;
    const pct = ahora.cinco.pct;
    if (pctAntes === null) return;
    // La sesión se renovó: bajó de golpe.
    if (pctAntes >= 30 && pct <= pctAntes - 25) {
      this.estado.energia = limitar(this.estado.energia + 30);
      this.estado.felicidad = limitar(this.estado.felicidad + 10);
      this.mostrar({ msg: azar(FRASES.renovado), anim: 'saltar' }, true);
    } else if (pctAntes < 85 && pct >= 85) {
      this.mostrar({ msg: azar(FRASES.panico).replace('{p}', Math.round(pct)), anim: 'agotado' }, true);
    } else if (pctAntes < 60 && pct >= 60) {
      this.mostrar({ msg: azar(FRASES.estres).replace('{p}', Math.round(pct)), anim: 'no' }, true);
    }
  }

  // Ejecuta `claude -p /usage` (no gasta tokens) y actualiza los límites.
  async consultarLimites(manual) {
    if (this.consultando) return;
    this.consultando = true;
    this.ultimaConsulta = Date.now();
    if (this.vista) this.vista.webview.postMessage({ tipo: 'consultando', activo: true });
    try {
      await consultarUsage(this.base(), this.config().get('rutaClaude', ''));
      this.actualizarLimites();
      this.refrescar();
      if (manual) {
        const l = this.limites;
        const txt = l ? `Sesión ${l.cinco ? Math.round(l.cinco.pct) + '%' : 's/d'} · semana ${l.semana ? Math.round(l.semana.pct) + '%' : 's/d'}` : 'listo';
        this.mostrar({ msg: `Me fijé: ${txt} 📊`, anim: 'mimo' }, true);
      }
    } catch (err) {
      console.error('Claudegotchi: /usage falló', err);
      if (manual) vscode.window.showWarningMessage(`Claudegotchi: no pude consultar /usage: ${err.message}`);
    } finally {
      this.consultando = false;
      if (this.vista) this.vista.webview.postMessage({ tipo: 'consultando', activo: false });
    }
  }

  consultarSiToca() {
    const cada = this.config().get('consultarUsageCadaMin', 15);
    if (!cada || cada <= 0) return;
    if (!vscode.window.state.focused) return; // no consultar con la ventana en segundo plano
    if (Date.now() - this.ultimaConsulta < cada * 60000) return;
    this.consultarLimites(false);
  }

  tick() {
    avanzar(this.estado, Date.now(), this.factorTiempo());
    this.consultarSiToca();
    this.actualizarLimites();
    this.leerTokens();
    this.guardar();
    this.refrescar();
    this.revisarAvisos();
  }

  accion(nombre) {
    avanzar(this.estado, Date.now(), this.factorTiempo());
    const r = hacer(this.estado, nombre);
    this.guardar();
    this.refrescar();
    this.mostrar(r, nombre === 'guardar');
  }

  mostrar(r, silencioso) {
    if (this.vista && this.vista.visible) {
      this.vista.webview.postMessage({ tipo: 'reaccion', ...r });
    } else if (r.msg && !silencioso) {
      vscode.window.setStatusBarMessage(`${etapaDe(this.estado).nombre}: ${r.msg}`, 4000);
    }
  }

  reiniciar() {
    this.estado = estadoNuevo();
    this.guardar();
    this.refrescar();
    if (this.vista) this.vista.webview.postMessage({ tipo: 'reaccion', msg: '¡Hola! Acabo de nacer 🥚', anim: 'crecer' });
  }

  alGuardarArchivo() {
    const config = vscode.workspace.getConfiguration('claudegotchi');
    if (!config.get('premiarAlGuardar', true) || this.estado.durmiendo) return;
    const ahora = Date.now();
    if (ahora - this.ultimoPremioGuardar < 5 * 60 * 1000) return;
    this.ultimoPremioGuardar = ahora;
    this.accion('guardar');
  }

  refrescar() {
    const e = this.estado;
    const etapa = etapaDe(e);
    const lim = this.limites;
    const animo = animoDe(e, lim);
    const icono = e.durmiendo ? '💤'
      : animo === 'En pánico' || animo === 'Sin pilas (límite)' ? '😱'
      : animo === 'Estresado' ? '😬'
      : animo === 'Feliz de la vida' ? '😄'
      : ['Con hambre', 'Triste', 'Con sueño', 'Lleno de migas'].includes(animo) ? '🥺' : '🙂';
    const txtLim = lim
      ? (lim.antiguedad ? `\nLímites (dato de ${lim.antiguedad}):` : '')
        + `\nSesión 5 h: ${lim.cinco ? Math.round(lim.cinco.pct) + '%' + (lim.cinco.renueva ? ' (renueva ' + lim.cinco.renueva + ')' : '') : 's/d'}`
        + ` · Semana: ${lim.semana ? Math.round(lim.semana.pct) + '%' + (lim.semana.renueva ? ' (' + lim.semana.renueva + ')' : '') : 's/d'}`
      : '';
    this.barra.text = `🍪 ${etapa.nombre} ${icono}` + (lim && lim.cinco ? ` ${Math.round(lim.cinco.pct)}%` : '');
    this.barra.tooltip = `${etapa.nombre} está: ${animo}\nSaciedad ${Math.round(e.saciedad)} · Felicidad ${Math.round(e.felicidad)} · Energía ${Math.round(e.energia)} · Limpieza ${Math.round(e.limpieza)}\nTokens de Claude hoy: ${formatoTokens(e.tokensHoy)}${txtLim}\nClic para abrir`;
    escribirMascota(this.base(), { nombre: etapa.nombre, icono, animo });
    if (this.vista) {
      this.vista.webview.postMessage({
        tipo: 'estado', estado: e, etapa, animo, etapas: ETAPAS, limites: lim,
        tokensHoy: formatoTokens(e.tokensHoy), modo: this.config().get('modo', 'tokens'),
      });
    }
  }

  revisarAvisos() {
    const config = vscode.workspace.getConfiguration('claudegotchi');
    if (!config.get('avisos', true)) return;
    const e = this.estado;
    const nombre = etapaDe(e).nombre;
    const reglas = [
      { clave: 'hambre', activa: e.saciedad < 25 && !e.durmiendo, texto: `${nombre} tiene hambre 🍪`, boton: 'Dar galleta', accion: 'galleta' },
      { clave: 'sueño', activa: e.energia < 15 && !e.durmiendo, texto: `${nombre} se está durmiendo parado 😴`, boton: 'Mandarlo a dormir', accion: 'dormir' },
      { clave: 'migas', activa: e.limpieza < 25, texto: `${nombre} está lleno de migas`, boton: 'Limpiar', accion: 'limpiar' },
    ];
    const lim = this.limites;
    if (lim && lim.cinco) {
      reglas.push({ clave: 'cinco80', activa: lim.cinco.pct >= 80, texto: `${nombre}: ya usaste el ${Math.round(lim.cinco.pct)}% de la sesión de 5 h` + (lim.cinco.renueva ? ` (se renueva a las ${lim.cinco.renueva})` : '') });
    }
    if (lim && lim.semana) {
      reglas.push({ clave: 'semana80', activa: lim.semana.pct >= 80, texto: `${nombre}: ya usaste el ${Math.round(lim.semana.pct)}% del límite semanal` + (lim.semana.renueva ? ` (se renueva el ${lim.semana.renueva})` : '') });
    }
    for (const r of reglas) {
      if (r.activa && !e.avisos[r.clave]) {
        e.avisos[r.clave] = true;
        const aviso = r.boton ? vscode.window.showInformationMessage(r.texto, r.boton) : vscode.window.showWarningMessage(r.texto);
        aviso.then((elegido) => {
          if (elegido && r.accion) this.accion(r.accion);
        });
      } else if (!r.activa && e.avisos[r.clave]) {
        e.avisos[r.clave] = false;
      }
    }
    this.guardar();
  }

  // WebviewViewProvider
  resolveWebviewView(vista) {
    this.vista = vista;
    const media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    vista.webview.options = { enableScripts: true, localResourceRoots: [media] };
    vista.webview.html = this.html(vista.webview, media);
    vista.webview.onDidReceiveMessage((m) => {
      if (m.tipo === 'listo') this.refrescar();
      if (m.tipo === 'accion' && m.accion === 'usage') this.consultarLimites(true);
      else if (m.tipo === 'accion') this.accion(m.accion);
    });
    vista.onDidChangeVisibility(() => vista.visible && this.refrescar());
    vista.onDidDispose(() => (this.vista = undefined));
  }

  html(webview, media) {
    const nonce = [...Array(32)].map(() => Math.random().toString(36)[2]).join('');
    const css = webview.asWebviewUri(vscode.Uri.joinPath(media, 'gotchi.css'));
    const js = webview.asWebviewUri(vscode.Uri.joinPath(media, 'gotchi.js'));
    return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${css}">
<title>Claudegotchi</title>
</head>
<body>
  <div class="carcasa">
    <div class="pantalla" id="pantalla">
      <div class="globo oculto" id="globo"></div>
      <div class="galleta-cae" id="galletaCae" aria-hidden="true"></div>
      <svg id="bicho" viewBox="0 0 200 200" role="img" aria-label="Mascota naranja con forma de chispa">
        <g id="escala">
          <g class="flotar"><g id="cuerpo">
            <g id="rayos"></g>
            <circle cx="100" cy="112" r="56" class="piel"/>
            <g id="corona" class="oculto">
              <path d="M78 62 l6 -18 l10 12 l6 -16 l6 16 l10 -12 l6 18 z" class="oro"/>
            </g>
            <ellipse cx="72" cy="128" rx="9" ry="5" class="cachete"/>
            <ellipse cx="128" cy="128" rx="9" ry="5" class="cachete"/>
            <g id="ojos">
              <ellipse cx="82" cy="104" rx="8" ry="10" class="tinta"/>
              <ellipse cx="118" cy="104" rx="8" ry="10" class="tinta"/>
              <circle cx="85" cy="100" r="3" class="brillo"/>
              <circle cx="121" cy="100" r="3" class="brillo"/>
            </g>
            <g id="ojosFelices" class="oculto trazo">
              <path d="M74 107 q8 -10 16 0"/><path d="M110 107 q8 -10 16 0"/>
            </g>
            <g id="ojosDormidos" class="oculto trazo">
              <path d="M74 103 q8 7 16 0"/><path d="M110 103 q8 7 16 0"/>
            </g>
            <path id="boca" d="M88 130 q12 10 24 0" class="trazo"/>
            <path id="gota" class="oculto agua" d="M146 86 q6 10 0 14 q-6 -4 0 -14 z"/>
          </g></g>
        </g>
        <g id="migas"></g>
        <text id="zzz" x="150" y="60" class="oculto">z Z</text>
      </svg>
      <div class="efectos" id="efectos"></div>
    </div>

    <div class="cabecera">
      <strong id="nombre">Chispita</strong>
      <span id="animo">Tranqui</span>
    </div>

    <ul class="indicadores">
      <li><span>🍪 Saciedad</span><i><b id="b-saciedad"></b></i></li>
      <li><span>❤️ Felicidad</span><i><b id="b-felicidad"></b></i></li>
      <li><span>⚡ Energía</span><i><b id="b-energia"></b></i></li>
      <li><span>✨ Limpieza</span><i><b id="b-limpieza"></b></i></li>
    </ul>

    <section class="limites" aria-label="Límites de uso de Claude">
      <h2>Límites de Claude <small id="limitesEdad">% usado</small></h2>
      <button class="usage" id="btn-usage" data-accion="usage" title="Ejecuta claude -p /usage (no gasta tokens)">🔄 Consultar /usage</button>
      <ul class="indicadores invertido" id="limitesLista" hidden>
        <li><span>⏳ Sesión 5 h</span><i><b id="l-cinco"></b></i><em id="l-cinco-txt"></em></li>
        <li><span>📅 Semana</span><i><b id="l-semana"></b></i><em id="l-semana-txt"></em></li>
      </ul>
      <p class="sin-datos" id="limitesVacio">Todavía no hay datos. Aparecen después de la próxima respuesta de Claude Code (planes Pro, Max y Ultra).</p>
    </section>

    <div class="botones">
      <button id="btn-galleta" data-accion="galleta">🍪 Galleta</button>
      <button id="btn-jugar" data-accion="jugar">🎈 Jugar</button>
      <button id="btn-dormir" data-accion="dormir">💤 Dormir</button>
      <button id="btn-limpiar" data-accion="limpiar">🧽 Limpiar</button>
    </div>

    <dl class="datos">
      <div><dt>Galletas</dt><dd id="galletas">0</dd></div>
      <div><dt>Edad</dt><dd id="edad">0 min</dd></div>
      <div><dt>Próxima etapa</dt><dd id="proxima">—</dd></div>
      <div><dt id="tokensRotulo">Tokens hoy</dt><dd id="tokens">0</dd></div>
    </dl>
  </div>
  <script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
  }
}

function activate(context) {
  const mascota = new Mascota(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('claudegotchi.vista', mascota),
    vscode.commands.registerCommand('claudegotchi.abrir', () => vscode.commands.executeCommand('claudegotchi.vista.focus')),
    vscode.commands.registerCommand('claudegotchi.galleta', () => mascota.accion('galleta')),
    vscode.commands.registerCommand('claudegotchi.jugar', () => mascota.accion('jugar')),
    vscode.commands.registerCommand('claudegotchi.dormir', () => mascota.accion('dormir')),
    vscode.commands.registerCommand('claudegotchi.limpiar', () => mascota.accion('limpiar')),
    vscode.commands.registerCommand('claudegotchi.usage', () => mascota.consultarLimites(true)),
    vscode.commands.registerCommand('claudegotchi.reiniciar', async () => {
      const r = await vscode.window.showWarningMessage(
        '¿Empezar de cero? Se pierden las galletas y la etapa actual.',
        { modal: true },
        'Sí, empezar de cero'
      );
      if (r) mascota.reiniciar();
    }),
    vscode.workspace.onDidSaveTextDocument(() => mascota.alGuardarArchivo())
  );
}

function deactivate() {}

module.exports = { activate, deactivate, _interno: { estadoNuevo, avanzar, hacer, etapaDe, animoDe, aplicarTokens, formatoTokens, leerLimites } };
