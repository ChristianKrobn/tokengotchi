// Tokengotchi: mascota virtual estilo tamagotchi para VS Code.
// El estado vive en globalState, así que sigue "viviendo" entre sesiones:
// al volver a abrir VS Code se descuenta el tiempo que pasó (hasta 48 h).
// Los textos están en i18n/<idioma>.json (ver idioma.js).
const vscode = require('vscode');
const { LectorTokens, carpetaBase } = require('./tokens');
const { leerLimites, escribirMascota } = require('./limites');
const { consultarUsage } = require('./usage');
const { Actividad } = require('./actividad');
const { Traductor, resolver, disponibles } = require('./idioma');

const VERSION = require('./package.json').version;
const CLAVE = 'tokengotchi.estado';
const CLAVE_LECTOR = 'tokengotchi.lector';
const HORA = 3600 * 1000;
const TICK_MS = 20 * 1000;
const RAPIDO_MS = 1500; // lectura de las transcripciones activas, para seguir a Claude en vivo

// En modo "tokens", el paso del tiempo pesa poco: lo que cansa es el laburo.
const FACTOR_TIEMPO = { tokens: 0.25, tiempo: 1 };

// Cuánto baja cada atributo por cada "punto" de tokens (ver tokengotchi.tokensPorPunto).
const DESGASTE_TOKENS = { energia: 0.5, saciedad: 1.5, felicidad: 0.4 };

// Cuánto cambia cada indicador por hora (0 a 100).
const RITMO = {
  saciedad: -8,
  felicidad: -5,
  energiaDespierto: -4,
  energiaDormido: +40,
  energiaDescanso: +10, // modo tokens: despierto y sin que Claude trabaje
  limpieza: -3,
};

const ETAPAS = [
  { id: 'bebe', desde: 0, escala: 0.62 },
  { id: 'novato', desde: 10, escala: 0.8 },
  { id: 'campeon', desde: 40, escala: 0.95 },
  { id: 'mega', desde: 100, escala: 1.05, corona: true },
  // Secreta: además de galletas, pide días distintos en los que comió al menos una (dedicación, no apuro).
  { id: 'leyenda', desde: 500, dias: 30, escala: 1.08, corona: true },
];

// Si lo despierta una tarea de Claude (y no el botón), queda de mal humor un rato. Una galleta se lo pasa.
const MALHUMOR_MS = 15 * 60 * 1000;
const MALHUMOR_FELICIDAD = 8;

const ANIMOS_MAL = ['hambre', 'triste', 'sueno', 'migas'];
const ANIMOS_ESTRES = ['estresado', 'panico', 'sinPilas'];
const DIBUJOS = ['sol', 'ccito'];
const VOCES = ['no', 'avisos', 'todo'];
// Con la voz en "avisos" solo se leen estas frases (y el fin de una tarea larga).
const FRASES_IMPORTANTES = ['agotado', 'despertado', 'llamado', 'renovado', 'estres', 'panico', 'crecer', 'voz'];
const TAREA_LARGA_MS = 20000;

function formatoTokens(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
  if (n >= 1e3) return Math.round(n / 1e3) + 'k';
  return String(Math.round(n));
}

const limitar = (n) => Math.max(0, Math.min(100, n));

// Nombre corto para mostrar un tipo de agente ("context7-plugin:docs-researcher" -> "docs-researcher").
const nombreAgente = (t) => String(t || 'agente').split(':').pop();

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
    diasCuidado: 0, // días distintos en los que comió al menos una galleta
    ultimoDiaCuidado: '',
    malhumorHasta: 0,
  };
}

// Lo despertó una tarea de Claude: se levanta, pero enojado.
function despertarPorTarea(e, ahora = Date.now()) {
  e.durmiendo = false;
  e.malhumorHasta = ahora + MALHUMOR_MS;
  e.felicidad = limitar(e.felicidad - MALHUMOR_FELICIDAD);
}

// Las funciones de lógica devuelven reacciones { frase, anim, vars }:
// "frase" es la clave en i18n (frases.<clave>), la mascota la traduce al mostrarla.

// Descuenta atributos según los tokens que usó Claude Code.
// uso = { esfuerzo, crudos } (ver tokens.js). presion (0 a 100): el mayor % usado
// entre la sesión de 5 h y la semana; cuanto más cerca del límite, más tristeza.
function aplicarTokens(e, uso, tokensPorPunto, presion = 0) {
  if (!uso || uso.esfuerzo <= 0) return null;
  e.tokensHoy += uso.crudos;
  e.tokensTotal += uso.crudos;
  const puntos = Math.min(60, uso.esfuerzo / Math.max(1000, tokensPorPunto));
  const tristeza = DESGASTE_TOKENS.felicidad * (e.energia < 20 ? 2 : 1) * (1 + presion / 100);
  e.energia = limitar(e.energia - puntos * DESGASTE_TOKENS.energia);
  e.saciedad = limitar(e.saciedad - puntos * DESGASTE_TOKENS.saciedad);
  e.felicidad = limitar(e.felicidad - puntos * tristeza);

  const vars = { n: formatoTokens(uso.crudos) };
  if (e.durmiendo && puntos >= 1) {
    despertarPorTarea(e);
    return { frase: 'despertado', anim: 'no', vars };
  }
  if (e.energia < 15) return { frase: 'agotado', anim: 'agotado', vars };
  if (puntos >= 3) return { frase: 'laburo', anim: 'agotado', vars };
  return null;
}

const alcanzada = (e, et) => e.galletas >= et.desde && (e.diasCuidado || 0) >= (et.dias || 0);

function etapaDe(e) {
  return ETAPAS.filter((et) => alcanzada(e, et)).pop();
}

// Devuelve la clave del ánimo (animo.<clave> en i18n).
function animoDe(e, lim, ahora = Date.now()) {
  if (e.durmiendo) return 'durmiendo';
  const cinco = lim && lim.cinco ? lim.cinco.pct : 0;
  const semana = lim && lim.semana ? lim.semana.pct : 0;
  if (cinco >= 100 || semana >= 100) return 'sinPilas';
  if (cinco >= 85 || semana >= 90) return 'panico';
  if (cinco >= 60 || semana >= 75) return 'estresado';
  if ((e.malhumorHasta || 0) > ahora) return 'malhumor';
  if (e.saciedad < 25) return 'hambre';
  if (e.energia < 20) return 'sueno';
  if (e.limpieza < 30) return 'migas';
  if (e.felicidad < 30) return 'triste';
  const promedio = (e.saciedad + e.felicidad + e.energia + e.limpieza) / 4;
  if (promedio > 80) return 'feliz';
  return 'tranqui';
}

// Avanza el reloj de la mascota hasta "ahora".
// factor < 1 hace que el tiempo desgaste menos (modo tokens). Dormir recupera igual.
// energiaPorTiempo = false (modo tokens): estar despierto no gasta energía; solo los tokens.
// descansando = true (modo tokens, Claude sin trabajar): recupera energía de a poco aunque esté despierto.
function avanzar(e, ahora = Date.now(), factor = 1, energiaPorTiempo = true, descansando = false) {
  const h = Math.min(Math.max(0, (ahora - e.ultimo) / HORA), 48);
  const hd = h * factor;
  e.saciedad = limitar(e.saciedad + RITMO.saciedad * hd);
  e.limpieza = limitar(e.limpieza + RITMO.limpieza * hd);
  let tristeza = -RITMO.felicidad;
  if (e.saciedad < 25) tristeza += 5;
  if (e.limpieza < 30) tristeza += 4;
  e.felicidad = limitar(e.felicidad - tristeza * hd);
  const gastoDespierto = energiaPorTiempo ? RITMO.energiaDespierto * hd : descansando ? RITMO.energiaDescanso * h : 0;
  e.energia = limitar(e.energia + (e.durmiendo ? RITMO.energiaDormido * h : gastoDespierto));
  const hoy = new Date(ahora).toDateString();
  if (e.diaTokens !== hoy) { e.diaTokens = hoy; e.tokensHoy = 0; }
  if (e.durmiendo && e.energia >= 100) e.durmiendo = false; // se despierta solo
  e.ultimo = ahora;
  return e;
}

// Aplica una acción y devuelve la reacción para mostrar.
// modo 'tokens': la energía solo la gastan los tokens (jugar no cansa).
// modo 'tiempo': tamagotchi clásico, jugar cansa.
// Mientras Claude trabaja solo acepta galletas (premiar al guardar sigue andando: no es algo que se le pide).
const OCUPADO_NO = ['jugar', 'dormir', 'limpiar', 'mimo'];

// trabajando = true: Claude está trabajando.
function hacer(e, accion, modo = 'tiempo', trabajando = false) {
  const antes = etapaDe(e).id;
  let r;
  if (e.durmiendo && accion !== 'dormir' && accion !== 'limpiar') {
    r = { frase: 'durmiendo', anim: 'no' };
  } else if (trabajando && OCUPADO_NO.includes(accion)) {
    r = { frase: 'ocupado', anim: 'no' };
  } else {
    switch (accion) {
      case 'galleta':
        if (e.saciedad >= 95) {
          e.felicidad = limitar(e.felicidad - 5);
          r = { frase: 'lleno', anim: 'no' };
        } else {
          e.saciedad = limitar(e.saciedad + 18);
          e.felicidad = limitar(e.felicidad + 6);
          e.limpieza = limitar(e.limpieza - 7);
          e.galletas += 1;
          const hoy = new Date().toDateString();
          if (e.ultimoDiaCuidado !== hoy) { e.ultimoDiaCuidado = hoy; e.diasCuidado = (e.diasCuidado || 0) + 1; }
          e.malhumorHasta = 0; // una galleta le pasa el mal humor
          r = { frase: 'galleta', anim: 'comer' };
        }
        break;
      case 'jugar':
        if (e.energia < 15) {
          r = { frase: 'cansado', anim: 'no' };
        } else {
          e.felicidad = limitar(e.felicidad + 15);
          if (modo === 'tiempo') {
            e.energia = limitar(e.energia - 12);
            e.saciedad = limitar(e.saciedad - 6);
          } else {
            e.saciedad = limitar(e.saciedad - 3);
          }
          r = { frase: 'jugar', anim: 'saltar' };
        }
        break;
      case 'dormir':
        e.durmiendo = !e.durmiendo;
        r = e.durmiendo ? { frase: 'dormir', anim: 'dormir' } : { frase: 'despertar', anim: 'saltar' };
        break;
      case 'limpiar':
        if (e.limpieza >= 90) {
          r = { frase: 'yaLimpio', anim: 'limpiar' };
        } else {
          e.limpieza = 100;
          e.felicidad = limitar(e.felicidad + 3);
          r = { frase: 'limpiar', anim: 'limpiar' };
        }
        break;
      case 'mimo':
        e.felicidad = limitar(e.felicidad + 2);
        r = { frase: 'mimo', anim: 'mimo' };
        break;
      case 'guardar':
        e.felicidad = limitar(e.felicidad + 2);
        r = { frase: 'guardar', anim: 'mimo' };
        break;
      default:
        r = { frase: '', anim: '' };
    }
  }
  const despues = etapaDe(e).id;
  if (despues !== antes) r = { frase: 'crecer', anim: 'crecer', vars: { etapaId: despues } };
  return r;
}

class Mascota {
  constructor(context) {
    this.context = context;
    this.vista = undefined;
    this.ultimoPremioGuardar = 0;
    this.primeraVez = !context.globalState.get(CLAVE);
    this.estado = Object.assign(estadoNuevo(), context.globalState.get(CLAVE) || {});
    this.lector = new LectorTokens(context.globalState.get(CLAVE_LECTOR));
    this.actividad = new Actividad();
    this.limites = null;
    this.barraBase = '';
    this.ultimoAgotado = 0;
    this.cargarIdioma();
    this.avanzarReloj();
    this.guardar();

    this.barra = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.barra.command = 'tokengotchi.abrir';
    this.barra.show();
    context.subscriptions.push(this.barra);

    const timer = setInterval(() => this.tick(), TICK_MS);
    const rapido = setInterval(() => this.leerRapido(), RAPIDO_MS);
    context.subscriptions.push({ dispose: () => { clearInterval(timer); clearInterval(rapido); this.lector.cerrar(); } });
    this.lector.vigilar(this.base(), () => this.programarLectura());

    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration((ev) => {
      if (ev.affectsConfiguration('tokengotchi.idioma')) {
        this.cargarIdioma();
        if (this.vista) this.dibujarVista();
        this.refrescar();
        setTimeout(() => this.mostrar({ frase: 'idioma', anim: 'saltar' }, true), 400);
      }
      if (['modo', 'dibujo', 'vozVolumen', 'ocio'].some((k) => ev.affectsConfiguration(`tokengotchi.${k}`))) this.refrescar();
      if (ev.affectsConfiguration('tokengotchi.voz')) {
        this.refrescar();
        if (this.voz() !== 'no') setTimeout(() => this.mostrar({ frase: 'voz', anim: 'saltar' }, true), 300);
      }
    }));

    this.actualizarLimites(true);
    this.leerTokens(true); // cuenta lo que se usó con VS Code cerrado
    this.consultando = false;
    this.ultimaConsulta = 0;
    setTimeout(() => this.consultarSiToca(), 5000);
    this.guardar();
    this.refrescar();
  }

  // ---- Idioma ----

  cargarIdioma() {
    const codigo = resolver(this.config().get('idioma', 'auto'), vscode.env.language);
    this.i18n = new Traductor(codigo);
  }

  t(clave, vars) {
    return this.i18n.t(clave, vars);
  }

  nombreEtapa(etapa) {
    return this.t(`etapas.${etapa.id}`);
  }

  hora(seg, conDia) {
    if (!seg) return '';
    const d = new Date(seg * 1000);
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const dias = this.i18n.datos.dias || [];
    return conDia ? `${dias[d.getDay()] || ''} ${hm}`.trim() : hm;
  }

  antiguedad(ms) {
    const min = Math.floor(ms / 60000);
    if (min < 15) return '';
    if (min < 60) return this.t('ui.antiguedad.minutos', { n: min });
    const h = Math.floor(min / 60);
    return h < 24 ? this.t('ui.antiguedad.horas', { n: h }) : this.t('ui.antiguedad.dias', { n: Math.floor(h / 24) });
  }

  // Los límites con las horas y la antigüedad escritas en el idioma actual.
  limitesTraducidos() {
    const l = this.limites;
    if (!l) return null;
    const ventana = (v, conDia) => v && {
      pct: v.pct,
      renueva: v.resetsAt ? this.hora(v.resetsAt, conDia) : (v.renueva ? this.t('ui.limites.seRenovo') : ''),
    };
    return {
      cinco: ventana(l.cinco, false),
      semana: ventana(l.semana, true),
      antiguedad: l.actualizado ? this.antiguedad(Date.now() - l.actualizado) : '',
    };
  }

  // ---- Ajustes ----

  config() {
    return vscode.workspace.getConfiguration('tokengotchi');
  }

  modo() {
    return this.config().get('modo', 'tokens') === 'tiempo' ? 'tiempo' : 'tokens';
  }

  dibujo() {
    const d = this.config().get('dibujo', 'sol');
    return DIBUJOS.includes(d) ? d : 'sol';
  }

  voz() {
    const v = this.config().get('voz', 'no');
    return VOCES.includes(v) ? v : 'no';
  }

  factorTiempo() {
    return FACTOR_TIEMPO[this.modo()] ?? 1;
  }

  base() {
    return carpetaBase(this.config().get('carpetaClaude', ''));
  }

  async cambiarAjuste(clave, valor) {
    try {
      await this.config().update(clave, valor, vscode.ConfigurationTarget.Global);
    } catch (err) {
      console.error('Tokengotchi: no pude guardar el ajuste', clave, err);
    }
  }

  async elegirIdioma() {
    const actual = this.config().get('idioma', 'auto');
    const opciones = [{ label: this.t('ui.menu.idiomaAuto'), codigo: 'auto' }]
      .concat(disponibles().map((i) => ({ label: i.nombre, description: i.codigo, codigo: i.codigo })));
    for (const o of opciones) if (o.codigo === actual) o.label = '$(check) ' + o.label;
    const elegido = await vscode.window.showQuickPick(opciones, { placeHolder: this.t('ui.menu.idioma') });
    if (elegido) this.cambiarAjuste('idioma', elegido.codigo);
  }

  // ---- Reloj, tokens y actividad ----

  // En modo tokens, estar despierto no gasta energía: eso lo hacen solo los tokens.
  avanzarReloj() {
    const tokens = this.modo() === 'tokens';
    const descansando = tokens && !(this.actividad && this.actividad.trabajando());
    avanzar(this.estado, Date.now(), this.factorTiempo(), !tokens, descansando);
  }

  guardar() {
    this.context.globalState.update(CLAVE, this.estado);
  }

  // completo = true: todas las transcripciones (cada 20 s). false: solo las activas (cada 1,5 s).
  leerTokens(completo) {
    const conf = this.config();
    let uso;
    try {
      uso = this.lector.leer(this.base(), completo);
    } catch (err) {
      console.error('Tokengotchi: no pude leer las transcripciones', err);
      return;
    }
    if (completo) this.context.globalState.update(CLAVE_LECTOR, this.lector.exportar());

    // Tokens: en modo "tiempo" se leen igual (para no acumular), pero no cansan.
    if (uso.esfuerzo > 0) {
      if (this.modo() === 'tokens') {
        const r = aplicarTokens(this.estado, uso, conf.get('tokensPorPunto', 40000), this.presion());
        // Cada lectura trae poco: solo se muestran despertarse y el agotamiento (cada 3 min).
        if (r && r.anim === 'no') this.mostrar(r, true);
        else if (r && this.estado.energia < 15 && Date.now() - this.ultimoAgotado > 180000) {
          this.ultimoAgotado = Date.now();
          this.mostrar(r, true);
        }
      } else {
        this.estado.tokensHoy += uso.crudos;
        this.estado.tokensTotal += uso.crudos;
      }
      this.refrescar();
    }

    // Actividad en vivo: herramientas, agentes, fin del turno.
    this.reaccionarActividad(this.actividad.procesar(uso.eventos));
  }

  leerRapido() {
    this.leerTokens(false);
    this.reaccionarActividad(this.actividad.vencer());
  }

  // fs.watch avisa de cambios: se lee enseguida, agrupando avisos seguidos.
  programarLectura() {
    if (this.lecturaPendiente) return;
    this.lecturaPendiente = setTimeout(() => {
      this.lecturaPendiente = null;
      this.leerTokens(false);
    }, 250);
  }

  // Elige la reacción más importante de la pasada y la muestra.
  reaccionarActividad(reacciones) {
    if (reacciones && reacciones.length) {
      const prioridad = { fin: 6, agenteVuelve: 5, agenteFalla: 5, agenteSale: 4, error: 3, agentePerdido: 2, prompt: 1 };
      const r = reacciones.slice().sort((a, b) => (prioridad[b.clave] || 0) - (prioridad[a.clave] || 0))[0];
      const vars = { tipo: nombreAgente(r.tipo) };
      let reaccion = null;
      switch (r.clave) {
        case 'prompt':
          if (this.estado.durmiendo) {
            despertarPorTarea(this.estado);
            reaccion = { frase: 'llamado', anim: 'no' };
            this.refrescar();
          } else reaccion = { frase: 'prompt', anim: 'mimo' };
          break;
        case 'agenteSale': reaccion = { frase: 'agenteSale', anim: 'mimo', vars }; break;
        case 'agenteVuelve': reaccion = { frase: 'agenteVuelve', anim: 'absorber', vars }; break;
        case 'agenteFalla': reaccion = { frase: 'agenteFalla', anim: 'absorber', vars }; break;
        case 'agentePerdido': reaccion = { frase: 'agentePerdido', anim: 'no', vars }; break;
        case 'error': reaccion = { frase: 'error', anim: 'no' }; break;
        case 'fin': {
          const puntos = r.esfuerzo / Math.max(1000, this.config().get('tokensPorPunto', 40000));
          const n = formatoTokens(r.crudos);
          const pesado = puntos >= 3;
          let msg = this.i18n.frase(pesado ? 'finPesado' : 'fin', { n });
          const partes = [];
          if (r.herramientas) partes.push(this.t(r.herramientas === 1 ? 'resumen.herramienta' : 'resumen.herramientas', { n: r.herramientas }));
          if (r.agentes) partes.push(this.t(r.agentes === 1 ? 'resumen.mini' : 'resumen.minis', { n: r.agentes }));
          if (r.crudos && !pesado) partes.push(this.t('resumen.tokens', { n }));
          if (partes.length) msg += ` (${partes.join(', ')})`;
          reaccion = { msg, anim: pesado ? 'agotado' : 'saltar', importante: r.duracion > TAREA_LARGA_MS };
          break;
        }
        default:
      }
      if (reaccion) this.mostrar(reaccion, true);
    }
    if (this.actividad.cambio) {
      this.actividad.cambio = false;
      this.enviarActividad();
    }
  }

  // Manda la foto de la actividad a la vista (como mucho cada 300 ms).
  enviarActividad() {
    if (this.envioPendiente) return;
    this.envioPendiente = setTimeout(() => {
      this.envioPendiente = null;
      const foto = this.actividad.foto();
      this.pintarBarra(foto);
      if (this.vista) this.vista.webview.postMessage({ tipo: 'actividad', ...foto });
    }, 300);
  }

  pintarBarra(foto = this.actividad.foto()) {
    const pre = foto.trabajando ? '$(sync~spin) ' : '🍪 ';
    const minis = foto.agentes.length ? ` $(organization) ${foto.agentes.length}` : '';
    this.barra.text = pre + this.barraBase + minis;
  }

  presion() {
    const l = this.limites;
    return Math.max(l && l.cinco ? l.cinco.pct : 0, l && l.semana ? l.semana.pct : 0);
  }

  // ---- Límites de 5 h y semana ----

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
      this.estado.energia = limitar(this.estado.energia + 40);
      this.estado.felicidad = limitar(this.estado.felicidad + 10);
      this.mostrar({ frase: 'renovado', anim: 'saltar' }, true);
    } else if (pctAntes < 85 && pct >= 85) {
      this.mostrar({ frase: 'panico', anim: 'agotado', vars: { p: Math.round(pct) } }, true);
    } else if (pctAntes < 60 && pct >= 60) {
      this.mostrar({ frase: 'estres', anim: 'no', vars: { p: Math.round(pct) } }, true);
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
        const sd = this.t('ui.limites.sd');
        const c = l && l.cinco ? Math.round(l.cinco.pct) + '%' : sd;
        const s = l && l.semana ? Math.round(l.semana.pct) + '%' : sd;
        this.mostrar({ frase: 'consulta', anim: 'mimo', vars: { c, s } }, true);
      }
    } catch (err) {
      console.error('Tokengotchi: /usage falló', err);
      if (manual) {
        const motivo = err.codigo === 'sinClaude' ? this.t('avisos.usageSinClaude')
          : err.codigo === 'sinDatos' ? this.t('avisos.usageSinDatos') : err.message;
        vscode.window.showWarningMessage(this.t('avisos.usageFallo', { e: motivo + (err.detalle ? ` (${err.detalle})` : '') }));
      }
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
    this.avanzarReloj();
    this.consultarSiToca();
    this.actualizarLimites();
    this.leerTokens(true);
    this.guardar();
    this.refrescar();
    this.revisarAvisos();
  }

  // ---- Acciones ----

  accion(nombre) {
    this.avanzarReloj();
    const r = hacer(this.estado, nombre, this.modo(), this.actividad.trabajando());
    this.guardar();
    this.refrescar();
    this.mostrar(r, nombre === 'guardar');
  }

  // r = { frase, vars, anim } o { msg, anim }. importante: con la voz en "avisos", se lee.
  mostrar(r, silencioso) {
    if (!r) return;
    const vars = Object.assign({}, r.vars);
    if (vars.etapaId) vars.etapa = this.t(`etapas.${vars.etapaId}`);
    const msg = r.msg || (r.frase ? this.i18n.frase(r.frase, vars) : '');
    if (this.vista && this.vista.visible) {
      const importante = !!r.importante || FRASES_IMPORTANTES.includes(r.frase);
      this.vista.webview.postMessage({ tipo: 'reaccion', msg, anim: r.anim, importante });
    } else if (msg && !silencioso) {
      vscode.window.setStatusBarMessage(`${this.nombreEtapa(etapaDe(this.estado))}: ${msg}`, 4000);
    }
  }

  async pedirReinicio() {
    const si = this.t('avisos.reiniciarSi');
    const r = await vscode.window.showWarningMessage(this.t('avisos.reiniciarPregunta'), { modal: true }, si);
    if (r === si) this.reiniciar();
  }

  reiniciar() {
    this.estado = estadoNuevo();
    this.guardar();
    this.refrescar();
    this.mostrar({ frase: 'nacer', anim: 'crecer' }, true);
    setTimeout(() => this.mostrar({ frase: 'pistaMimo', anim: 'mimo' }, true), 3600);
  }

  alGuardarArchivo() {
    if (!this.config().get('premiarAlGuardar', true) || this.estado.durmiendo) return;
    const ahora = Date.now();
    if (ahora - this.ultimoPremioGuardar < 5 * 60 * 1000) return;
    this.ultimoPremioGuardar = ahora;
    this.accion('guardar');
  }

  // ---- Barra de estado y vista ----

  refrescar() {
    const e = this.estado;
    const etapa = etapaDe(e);
    const nombre = this.nombreEtapa(etapa);
    const lim = this.limitesTraducidos();
    const animo = animoDe(e, this.limites);
    const animoTexto = this.t(`animo.${animo}`);
    const icono = e.durmiendo ? '💤'
      : animo === 'panico' || animo === 'sinPilas' ? '😱'
      : animo === 'estresado' ? '😬'
      : animo === 'malhumor' ? '😠'
      : animo === 'feliz' ? '😄'
      : ANIMOS_MAL.includes(animo) ? '🥺' : '🙂';

    const sd = this.t('ui.limites.sd');
    const ventanaTxt = (v) => (v ? `${Math.round(v.pct)}%` + (v.renueva ? ` (${this.t('barra.renueva', { h: v.renueva })})` : '') : sd);
    const lineas = [
      this.t('barra.esta', { nombre, animo: animoTexto }),
      this.t('barra.atributos', { s: Math.round(e.saciedad), f: Math.round(e.felicidad), e: Math.round(e.energia), l: Math.round(e.limpieza) }),
      this.t('barra.tokensHoy', { n: formatoTokens(e.tokensHoy) }),
    ];
    if (lim) {
      if (lim.antiguedad) lineas.push(this.t('barra.limitesDato', { edad: lim.antiguedad }));
      lineas.push(`${this.t('barra.sesion', { v: ventanaTxt(lim.cinco) })} · ${this.t('barra.semana', { v: ventanaTxt(lim.semana) })}`);
    }
    lineas.push(this.t('barra.clic'));
    this.barraBase = `${nombre} ${icono}` + (lim && lim.cinco ? ` ${Math.round(lim.cinco.pct)}%` : '');
    this.barra.tooltip = lineas.join('\n');
    this.pintarBarra();

    escribirMascota(this.base(), {
      nombre, icono, animo: animoTexto,
      textos: { renueva: this.t('statusline.renueva'), semana: this.t('statusline.semana'), dias: this.i18n.datos.dias },
    });

    if (this.vista) {
      this.vista.webview.postMessage({
        tipo: 'estado', estado: e, animo, animoTexto, limites: lim,
        etapa: { ...etapa, nombre },
        etapas: ETAPAS.map((et) => ({ ...et, nombre: this.nombreEtapa(et) })),
        estres: ANIMOS_ESTRES.includes(animo),
        tokensHoy: formatoTokens(e.tokensHoy),
        modo: this.modo(),
        idioma: this.config().get('idioma', 'auto'),
        dibujo: this.dibujo(),
        voz: this.voz(),
        vozVolumen: Math.max(0, Math.min(100, Number(this.config().get('vozVolumen', 70)) || 0)),
        ocio: this.config().get('ocio', true) !== false,
      });
    }
  }

  revisarAvisos() {
    if (!this.config().get('avisos', true)) return;
    const e = this.estado;
    const nombre = this.nombreEtapa(etapaDe(e));
    const reglas = [
      { clave: 'hambre', activa: e.saciedad < 25 && !e.durmiendo, texto: this.t('avisos.hambre', { nombre }), boton: this.t('avisos.hambreBoton'), accion: 'galleta' },
      { clave: 'sueño', activa: e.energia < 15 && !e.durmiendo, texto: this.t('avisos.sueno', { nombre }), boton: this.t('avisos.suenoBoton'), accion: 'dormir' },
      { clave: 'migas', activa: e.limpieza < 25, texto: this.t('avisos.migas', { nombre }), boton: this.t('avisos.migasBoton'), accion: 'limpiar' },
    ];
    const lim = this.limitesTraducidos();
    if (lim && lim.cinco) {
      reglas.push({ clave: 'cinco80', activa: lim.cinco.pct >= 80, texto: this.t('avisos.cinco', { nombre, p: Math.round(lim.cinco.pct) }) + (lim.cinco.renueva ? this.t('avisos.cincoRenueva', { h: lim.cinco.renueva }) : '') });
    }
    if (lim && lim.semana) {
      reglas.push({ clave: 'semana80', activa: lim.semana.pct >= 80, texto: this.t('avisos.semana', { nombre, p: Math.round(lim.semana.pct) }) + (lim.semana.renueva ? this.t('avisos.semanaRenueva', { h: lim.semana.renueva }) : '') });
    }
    for (const r of reglas) {
      if (r.activa && !e.avisos[r.clave]) {
        e.avisos[r.clave] = true;
        const aviso = r.boton ? vscode.window.showInformationMessage(r.texto, r.boton) : vscode.window.showWarningMessage(r.texto);
        aviso.then((elegido) => { if (elegido && r.accion) this.accion(r.accion); });
      } else if (!r.activa && e.avisos[r.clave]) {
        e.avisos[r.clave] = false;
      }
    }
    this.guardar();
  }

  // WebviewViewProvider
  resolveWebviewView(vista) {
    this.vista = vista;
    this.media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    vista.webview.options = { enableScripts: true, localResourceRoots: [this.media] };
    this.dibujarVista();
    vista.webview.onDidReceiveMessage((m) => {
      if (m.tipo === 'listo') {
        this.refrescar(); this.enviarActividad();
        // Primera vez que se abre: que sepa que con un clic lo mima.
        if (this.primeraVez) { this.primeraVez = false; setTimeout(() => this.mostrar({ frase: 'pistaMimo', anim: 'mimo' }, true), 800); }
        return;
      }
      if (m.tipo === 'config') {
        const validos = { dibujo: DIBUJOS, voz: VOCES };
        const ok = m.clave === 'idioma' || m.clave === 'modo' || (validos[m.clave] && validos[m.clave].includes(m.valor));
        if (ok) this.cambiarAjuste(m.clave, m.valor);
        return;
      }
      if (m.tipo !== 'accion') return;
      if (m.accion === 'usage') this.consultarLimites(true);
      else if (m.accion === 'ajustes') vscode.commands.executeCommand('tokengotchi.ajustes');
      else if (m.accion === 'reiniciar') this.pedirReinicio();
      else if (['galleta', 'jugar', 'dormir', 'limpiar', 'mimo'].includes(m.accion)) this.accion(m.accion);
    });
    vista.onDidChangeVisibility(() => { if (vista.visible) { this.refrescar(); this.enviarActividad(); } });
    vista.onDidDispose(() => (this.vista = undefined));
  }

  dibujarVista() {
    this.vista.webview.html = this.html(this.vista.webview, this.media);
  }

  html(webview, media) {
    const t = (k, v) => escapar(this.t(k, v));
    const nonce = [...Array(32)].map(() => Math.random().toString(36)[2]).join('');
    const css = webview.asWebviewUri(vscode.Uri.joinPath(media, 'gotchi.css'));
    const js = webview.asWebviewUri(vscode.Uri.joinPath(media, 'gotchi.js'));
    const textos = JSON.stringify({ ...this.i18n.paraVista(), version: VERSION, idiomas: disponibles() }).replace(/</g, '\\u003c');
    const idiomaActual = this.config().get('idioma', 'auto');
    const opcionesIdioma = [{ codigo: 'auto', nombre: this.t('ui.menu.idiomaAuto') }].concat(disponibles())
      .map((i) => `<option value="${i.codigo}"${i.codigo === idiomaActual ? ' selected' : ''}>${escapar(i.nombre)}</option>`).join('');
    const modo = this.modo();
    const opciones = (lista, actual, rotulo) => lista
      .map((v) => `<option value="${v}"${v === actual ? ' selected' : ''}>${rotulo(v)}</option>`).join('');
    const dibujo = this.dibujo();
    const opcionesDibujo = opciones(DIBUJOS, dibujo, (v) => t(`ui.menu.dibujo${v === 'sol' ? 'Sol' : 'Ccito'}`));
    const opcionesVoz = opciones(VOCES, this.voz(), (v) => t(`ui.menu.voz${v[0].toUpperCase()}${v.slice(1)}`));
    return `<!doctype html>
<html lang="${this.i18n.codigo}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${css}">
<title>Tokengotchi</title>
</head>
<body class="dibujo-${dibujo}">
  <div class="carcasa">
    <div class="pantalla" id="pantalla">
      <div class="globo oculto" id="globo"></div>
      <div class="galleta-cae" id="galletaCae" aria-hidden="true"></div>
      <svg id="bicho" viewBox="0 0 200 200" role="img" aria-label="${t('ui.ariaMascota')}">
        <title>${t('ui.mimoAyuda')}</title>
        <defs>
          <radialGradient id="gradAura">
            <stop offset="55%" stop-color="#f2c14e" stop-opacity=".55"/>
            <stop offset="100%" stop-color="#f2c14e" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g id="escala">
          <g class="flotar"><g id="cuerpo">
            <circle id="aura" cx="100" cy="112" r="92" fill="url(#gradAura)"/>
            <g class="solo-sol">
              <g id="rayos"></g>
              <circle cx="100" cy="112" r="56" class="piel"/>
            </g>
            <g class="solo-ccito">
              <rect x="62" y="162" width="22" height="16" rx="7" class="cc-pata"/>
              <rect x="116" y="162" width="22" height="16" rx="7" class="cc-pata"/>
              <rect x="44" y="70" width="112" height="98" rx="18" class="cc-cuerpo"/>
              <rect x="54" y="90" width="10" height="40" rx="5" class="cc-reflejo"/>
              <g id="ccAntena">
                <path d="M100 71 V52" class="cc-antena-palo"/>
                <circle cx="100" cy="48" r="6" class="cc-luz"/>
              </g>
              <g id="ccCresta"></g>
              <g id="ccCasco">
                <path d="M50 88 C50 54 74 42 100 42 C126 42 150 54 150 88 Z" class="cc-casco"/>
                <path d="M64 70 C68 56 80 50 92 48" class="cc-brillo"/>
                <rect x="46" y="76" width="108" height="16" rx="8" class="cc-visera"/>
                <g id="ccLuces"></g>
              </g>
            </g>
            <g id="corona" class="oculto">
              <path d="M78 62 l6 -18 l10 12 l6 -16 l6 16 l10 -12 l6 18 z" class="oro"/>
              <circle id="gema" cx="100" cy="55" r="3.5" class="gema"/>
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
            <g id="cejas" class="oculto trazo">
              <path d="M72 88 l17 7"/><path d="M128 88 l-17 7"/>
            </g>
            <g id="ojosDormidos" class="oculto trazo">
              <path d="M74 103 q8 7 16 0"/><path d="M110 103 q8 7 16 0"/>
            </g>
            <path id="boca" d="M88 130 q12 10 24 0" class="trazo"/>
            <g id="laptop" class="oculto">
              <path d="M72 160 L79 135 L121 135 L128 160 Z" class="lap-tapa"/>
              <circle cx="100" cy="148" r="4.5" class="lap-logo"/>
              <rect x="62" y="158" width="76" height="7" rx="3.5" class="lap-base"/>
            </g>
            <path id="gota" class="oculto agua" d="M146 86 q6 10 0 14 q-6 -4 0 -14 z"/>
          </g></g>
          <g id="estrellas">
            <path d="M100 30 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 z"/>
            <path d="M100 30 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 z" transform="rotate(120 100 112)"/>
            <path d="M100 30 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 z" transform="rotate(240 100 112)"/>
          </g>
        </g>
        <g id="migas"></g>
        <g id="pelota" class="oculto">
          <circle cx="166" cy="178" r="9" class="pelota"/>
          <path d="M157 178 h18 M166 169 q-6 9 0 18" class="pelota-raya"/>
        </g>
        <text id="zzz" x="150" y="60" class="oculto">z Z</text>
      </svg>
      <div class="efectos" id="efectos"></div>
      <div class="minis" id="minis"></div>
      <div class="tarea" id="tarea" hidden><span id="tareaIcono">💻</span><span id="tareaTexto"></span></div>
    </div>

    <div class="cabecera">
      <div class="nombre-animo"><strong id="nombre"></strong> <span id="animo"></span></div>
      <button class="btn-menu" id="btn-menu" aria-haspopup="true" aria-expanded="false" aria-controls="menu" title="${t('ui.menu.abrir')}">☰</button>
      <div class="menu" id="menu" role="menu" hidden>
        <label class="menu-titulo" for="sel-idioma">🌐 ${t('ui.menu.idioma')}</label>
        <select id="sel-idioma">${opcionesIdioma}</select>
        <div class="menu-titulo">⚙️ ${t('ui.menu.modo')}</div>
        <label class="menu-opcion"><input type="radio" name="modo" id="modo-tokens" value="tokens"${modo === 'tokens' ? ' checked' : ''}> ${t('ui.menu.modoTokens')}</label>
        <label class="menu-opcion"><input type="radio" name="modo" id="modo-tiempo" value="tiempo"${modo === 'tiempo' ? ' checked' : ''}> ${t('ui.menu.modoTiempo')}</label>
        <label class="menu-titulo" for="sel-dibujo">🎨 ${t('ui.menu.dibujo')}</label>
        <select id="sel-dibujo">${opcionesDibujo}</select>
        <label class="menu-titulo" for="sel-voz">🔊 ${t('ui.menu.voz')}</label>
        <select id="sel-voz">${opcionesVoz}</select>
        <div class="menu-titulo">🧰 ${t('ui.menu.acciones')}</div>
        <button class="menu-item" id="menu-usage" role="menuitem" data-accion="usage">🔄 ${t('ui.menu.usage')}</button>
        <button class="menu-item" id="menu-ajustes" role="menuitem" data-accion="ajustes">🔧 ${t('ui.menu.ajustes')}</button>
        <button class="menu-item peligro" id="menu-reiniciar" role="menuitem" data-accion="reiniciar">🥚 ${t('ui.menu.reiniciar')}</button>
        <p class="menu-acerca">${t('ui.menu.acerca', { v: VERSION })}</p>
      </div>
    </div>

    <ul class="indicadores">
      <li><span>${t('ui.indicadores.saciedad')}</span><i><b id="b-saciedad"></b></i></li>
      <li><span>${t('ui.indicadores.felicidad')}</span><i><b id="b-felicidad"></b></i></li>
      <li><span>${t('ui.indicadores.energia')}</span><i><b id="b-energia"></b></i></li>
      <li><span>${t('ui.indicadores.limpieza')}</span><i><b id="b-limpieza"></b></i></li>
    </ul>

    <section class="limites" aria-label="${t('ui.ariaLimites')}">
      <h2>${t('ui.limites.titulo')} <small id="limitesEdad">${t('ui.limites.pctUsado')}</small></h2>
      <button class="usage" id="btn-usage" data-accion="usage" title="${t('ui.botones.usageTitulo')}">${t('ui.botones.usage')}</button>
      <ul class="indicadores invertido" id="limitesLista" hidden>
        <li><span>${t('ui.limites.sesion')}</span><i><b id="l-cinco"></b></i><em id="l-cinco-txt"></em></li>
        <li><span>${t('ui.limites.semana')}</span><i><b id="l-semana"></b></i><em id="l-semana-txt"></em></li>
      </ul>
      <p class="sin-datos" id="limitesVacio">${t('ui.limites.sinDatos')}</p>
    </section>

    <div class="botones">
      <button id="btn-galleta" data-accion="galleta">${t('ui.botones.galleta')}</button>
      <button id="btn-jugar" data-accion="jugar">${t('ui.botones.jugar')}</button>
      <button id="btn-dormir" data-accion="dormir">${t('ui.botones.dormir')}</button>
      <button id="btn-limpiar" data-accion="limpiar">${t('ui.botones.limpiar')}</button>
    </div>

    <dl class="datos">
      <div><dt>${t('ui.datos.galletas')}</dt><dd id="galletas">0</dd></div>
      <div><dt>${t('ui.datos.edad')}</dt><dd id="edad"></dd></div>
      <div><dt>${t('ui.datos.proxima')}</dt><dd id="proxima">—</dd></div>
      <div><dt id="tokensRotulo">${t('ui.datos.tokensHoy')}</dt><dd id="tokens">0</dd></div>
    </dl>
    <footer class="version">Tokengotchi v${VERSION}</footer>
  </div>
  <script nonce="${nonce}" id="textos" type="application/json">${textos}</script>
  <script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
  }
}

function escapar(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function activate(context) {
  const mascota = new Mascota(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('tokengotchi.vista', mascota),
    vscode.commands.registerCommand('tokengotchi.abrir', () => vscode.commands.executeCommand('tokengotchi.vista.focus')),
    vscode.commands.registerCommand('tokengotchi.galleta', () => mascota.accion('galleta')),
    vscode.commands.registerCommand('tokengotchi.jugar', () => mascota.accion('jugar')),
    vscode.commands.registerCommand('tokengotchi.dormir', () => mascota.accion('dormir')),
    vscode.commands.registerCommand('tokengotchi.limpiar', () => mascota.accion('limpiar')),
    vscode.commands.registerCommand('tokengotchi.usage', () => mascota.consultarLimites(true)),
    vscode.commands.registerCommand('tokengotchi.idioma', () => mascota.elegirIdioma()),
    vscode.commands.registerCommand('tokengotchi.ajustes', () => vscode.commands.executeCommand('workbench.action.openSettings', `@ext:${context.extension.id}`)),
    vscode.commands.registerCommand('tokengotchi.reiniciar', () => mascota.pedirReinicio()),
    vscode.workspace.onDidSaveTextDocument(() => mascota.alGuardarArchivo())
  );
}

function deactivate() {}

module.exports = { activate, deactivate, _interno: { estadoNuevo, avanzar, hacer, etapaDe, animoDe, despertarPorTarea, MALHUMOR_MS, aplicarTokens, formatoTokens, leerLimites, ETAPAS, Mascota } };
