// Lado de la vista: dibuja a la mascota y le manda las acciones a la extensión.
// Los textos llegan en el JSON #textos (idioma elegido, con el español de base).
(function () {
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';

  let T = {};
  try { T = JSON.parse($('textos').textContent); } catch { T = {}; }
  const obtener = (clave) => clave.split('.').reduce((o, k) => (o == null ? undefined : o[k]), T);
  const t = (clave, vars) => {
    let v = obtener(clave);
    if (v === undefined) return clave;
    if (Array.isArray(v)) v = v[0];
    return String(v).replace(/\{([a-zA-Z]+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  };

  const BOCA = {
    feliz: 'M88 130 q12 10 24 0',
    abierta: 'M86 126 q14 26 28 0 z',
    triste: 'M88 138 q12 -10 24 0',
    dormida: 'M95 134 q5 3 10 0',
    enojada: 'M90 135 q10 -7 20 0',
    bostezo: 'M87 122 q13 36 26 0 z',
    silbo: 'M96 130 q4 7 8 0 z',
  };

  // CCito: la cresta de rayos de luz y las luces del casco.
  const cresta = $('ccCresta');
  for (let ang = -64; ang <= 64; ang += 16) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M91 66 C93 40 97 24 100 14 C103 24 107 40 109 66 Z');
    p.setAttribute('transform', `rotate(${ang} 100 88)`);
    cresta.appendChild(p);
  }
  const luces = $('ccLuces');
  for (let i = 0; i < 6; i++) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', String(61 + i * 16)); c.setAttribute('cy', '84'); c.setAttribute('r', '4');
    c.setAttribute('class', 'cc-luz');
    luces.appendChild(c);
  }

  // Rayos de la chispa alrededor del cuerpo.
  const rayos = $('rayos');
  for (let i = 0; i < 10; i++) {
    const largo = i % 2 ? 20 : 28;
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', '94');
    r.setAttribute('y', String(112 - 56 - largo + 12));
    r.setAttribute('width', '12');
    r.setAttribute('height', String(largo + 14));
    r.setAttribute('rx', '6');
    r.setAttribute('class', 'piel');
    r.setAttribute('transform', `rotate(${i * 36} 100 112)`);
    rayos.appendChild(r);
  }

  // Posiciones fijas para las migas (no saltan de lugar en cada refresco).
  const POS_MIGAS = Array.from({ length: 8 }, (_, i) => ({
    x: 30 + ((i * 53) % 140),
    y: 172 + ((i * 7) % 16),
    rot: (i * 47) % 90,
  }));

  let ultimo = null;
  let animando = false;

  function pintar(m) {
    ultimo = m;
    const e = m.estado;
    $('nombre').textContent = m.etapa.nombre;
    $('animo').textContent = m.animoTexto;
    for (const k of ['saciedad', 'felicidad', 'energia', 'limpieza']) {
      const b = $('b-' + k);
      b.style.width = Math.round(e[k]) + '%';
      b.className = e[k] < 25 ? 'bajo' : e[k] < 50 ? 'medio' : '';
    }
    $('galletas').textContent = e.galletas;
    $('edad').textContent = edad(Date.now() - e.nacimiento);
    const alcanzada = (et) => e.galletas >= et.desde && (e.diasCuidado || 0) >= (et.dias || 0);
    const prox = m.etapas.find((et) => !alcanzada(et));
    const faltan = prox ? Math.max(0, prox.desde - e.galletas) : 0;
    $('proxima').textContent = !prox ? t('ui.datos.yaGrande')
      : prox.dias ? t('ui.datos.proximaLeyenda', { etapa: prox.nombre, n: faltan, d: Math.max(0, prox.dias - (e.diasCuidado || 0)) })
      : t('ui.datos.proximaEn', { etapa: prox.nombre, n: faltan });
    $('tokens').textContent = m.tokensHoy;
    $('tokensRotulo').title = m.modo === 'tokens' ? t('ui.datos.tokensAyudaTokens') : t('ui.datos.tokensAyudaTiempo');

    const lim = m.limites;
    $('limitesLista').hidden = !lim;
    $('limitesVacio').hidden = !!lim;
    for (const [clave, id] of [['cinco', 'l-cinco'], ['semana', 'l-semana']]) {
      const v = lim && lim[clave];
      const b = $(id);
      b.style.width = v ? Math.round(v.pct) + '%' : '0';
      b.className = !v ? '' : v.pct >= 85 ? 'bajo' : v.pct >= 60 ? 'medio' : '';
      $(id + '-txt').textContent = v ? `${Math.round(v.pct)}%` + (v.renueva ? ` · ${v.renueva}` : '') : t('ui.limites.sd');
    }
    $('limitesEdad').textContent = lim && lim.antiguedad ? t('ui.limites.datoDe', { edad: lim.antiguedad }) : t('ui.limites.pctUsado');
    document.body.classList.toggle('panico', (m.animo === 'panico' || m.animo === 'sinPilas') && !e.durmiendo);

    $('escala').setAttribute('transform', `translate(100 112) scale(${m.etapa.escala}) translate(-100 -112)`);
    for (const et of m.etapas) document.body.classList.toggle('etapa-' + et.id, et.id === m.etapa.id);
    $('corona').classList.toggle('oculto', !m.etapa.corona);

    $('btn-dormir').textContent = e.durmiendo ? t('ui.botones.despertar') : t('ui.botones.dormir');
    document.body.classList.toggle('noche', e.durmiendo);

    // Dibujo, voz y ocio.
    for (const d of ['sol', 'ccito']) document.body.classList.toggle('dibujo-' + d, m.dibujo === d);
    if (voz.nivel !== m.voz && m.voz === 'no' && 'speechSynthesis' in window) speechSynthesis.cancel();
    voz.nivel = m.voz || 'no';
    voz.volumen = (m.vozVolumen ?? 70) / 100;
    ocioActivo = m.ocio !== false;
    if (!ocioActivo) terminarOcio();

    // El menú refleja los ajustes actuales.
    for (const [id, valor] of [['sel-idioma', m.idioma], ['sel-dibujo', m.dibujo], ['sel-voz', m.voz]]) {
      const sel = $(id);
      if (sel && valor && sel.value !== valor) sel.value = valor;
    }
    const radio = $(m.modo === 'tiempo' ? 'modo-tiempo' : 'modo-tokens');
    if (radio) radio.checked = true;

    // Migas según la limpieza.
    const migas = $('migas');
    const cant = Math.min(8, Math.floor((100 - e.limpieza) / 12));
    migas.innerHTML = '';
    for (let i = 0; i < cant; i++) {
      const p = POS_MIGAS[i];
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', p.x); r.setAttribute('y', p.y);
      r.setAttribute('width', '6'); r.setAttribute('height', '5'); r.setAttribute('rx', '1.5');
      r.setAttribute('class', 'miga');
      r.setAttribute('transform', `rotate(${p.rot} ${p.x + 3} ${p.y + 2})`);
      migas.appendChild(r);
    }

    if (!animando) cara(e);
    pintarBotones();
  }

  // Mientras Claude trabaja solo acepta galletas: el resto se ve apagado y explica por qué.
  // (Siguen andando al clic: la extensión contesta "ahora no".)
  function pintarBotones() {
    const dormido = !!(ultimo && ultimo.estado.durmiendo);
    for (const id of ['btn-jugar', 'btn-dormir', 'btn-limpiar']) {
      const ocupado = trabajando && !(id === 'btn-dormir' && dormido);
      const b = $(id);
      b.classList.toggle('ocupado', ocupado);
      b.setAttribute('aria-disabled', String(ocupado));
      if (ocupado) b.title = t('ui.botones.ocupadoTitulo'); else b.removeAttribute('title');
    }
  }

  function cara(e, forzada) {
    const estres = !!(ultimo && ultimo.estres);
    const triste = e.felicidad < 30 || e.saciedad < 25 || estres;
    const enojado = !!(ultimo && ultimo.animo === 'malhumor') && !e.durmiendo;
    const modo = forzada || (e.durmiendo ? 'dormida' : enojado ? 'enojada' : triste ? 'triste' : 'feliz');
    $('cejas').classList.toggle('oculto', modo !== 'enojada');
    $('ojos').classList.toggle('oculto', modo === 'dormida' || modo === 'contenta');
    $('ojosDormidos').classList.toggle('oculto', modo !== 'dormida');
    $('ojosFelices').classList.toggle('oculto', modo !== 'contenta');
    $('boca').setAttribute('d', modo === 'contenta' ? BOCA.feliz : BOCA[modo] || BOCA.feliz);
    $('boca').classList.toggle('relleno', false);
    $('zzz').classList.toggle('oculto', !e.durmiendo);
    $('gota').classList.toggle('oculto', !(e.saciedad < 25 || e.energia < 20 || estres) || e.durmiendo);
  }

  function edad(ms) {
    const min = Math.floor(ms / 60000);
    if (min < 60) return t('ui.edad.minutos', { m: min });
    const h = Math.floor(min / 60);
    if (h < 24) return t('ui.edad.horas', { h, m: min % 60 });
    return t('ui.edad.dias', { d: Math.floor(h / 24), h: h % 24 });
  }

  let timerGlobo;
  function decir(texto) {
    if (!texto) return;
    const g = $('globo');
    g.textContent = texto;
    g.classList.remove('oculto');
    clearTimeout(timerGlobo);
    timerGlobo = setTimeout(() => g.classList.add('oculto'), 3200);
  }

  function efecto(simbolos, n) {
    const cont = $('efectos');
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.textContent = simbolos[i % simbolos.length];
      s.style.left = 20 + Math.random() * 60 + '%';
      s.style.setProperty('--dx', Math.random() * 40 - 20 + 'px');
      s.style.animationDelay = i * 80 + 'ms';
      cont.appendChild(s);
      setTimeout(() => s.remove(), 1500);
    }
  }

  function animar(clase, ms) {
    const c = $('cuerpo');
    c.classList.remove('comer', 'saltar', 'mimo', 'no', 'crecer', 'agotado', 'bostezo', 'estirar', 'vuelta', 'suspiro', 'cabecear');
    void c.getBoundingClientRect();
    c.classList.add(clase);
    setTimeout(() => c.classList.remove(clase), ms);
  }

  function reaccionar(r) {
    terminarOcio();
    ultimaAccion = Date.now();
    hablar(r.msg, r.importante);
    if (!ultimo) { decir(r.msg); return; }
    animando = true;
    const terminar = (ms) => setTimeout(() => { animando = false; cara(ultimo.estado); }, ms);

    switch (r.anim) {
      case 'comer': {
        const g = $('galletaCae');
        $('boca').setAttribute('d', BOCA.abierta);
        $('boca').classList.add('relleno');
        g.classList.remove('cayendo'); void g.offsetWidth; g.classList.add('cayendo');
        setTimeout(() => {
          cara(ultimo.estado, 'contenta');
          animar('comer', 500);
          efecto(['❤️'], 2);
          decir(r.msg);
        }, 650);
        terminar(1500);
        return;
      }
      case 'saltar':
        cara(ultimo.estado, 'contenta'); animar('saltar', 800); efecto(['⭐', '🎈'], 3); break;
      case 'mimo':
        cara(ultimo.estado, 'contenta'); animar('mimo', 600); efecto(['❤️'], 1); break;
      case 'limpiar':
        efecto(['✨', '🫧'], 5); animar('mimo', 600); break;
      case 'crecer': {
        const p = $('pantalla');
        p.classList.remove('destello'); void p.offsetWidth; p.classList.add('destello');
        setTimeout(() => p.classList.remove('destello'), 1300);
        cara(ultimo.estado, 'contenta'); animar('crecer', 1200); efecto(['🎉', '✨', '⭐'], 7); break;
      }
      case 'absorber':
        cara(ultimo.estado, 'contenta'); animar('comer', 500); efecto(['✨', '📦'], 4); break;
      case 'agotado':
        cara(ultimo.estado, 'triste'); $('gota').classList.remove('oculto');
        animar('agotado', 1200); efecto(['💦', '😮‍💨'], 3); break;
      case 'no':
        animar('no', 500); break;
      default:
    }
    decir(r.msg);
    terminar(1000);
  }

  // ---- Voz: la del sistema, a través del navegador de la vista ----

  const voz = { nivel: 'no', volumen: 0.7 };
  const LANG_VOZ = { es: 'es', en: 'en', fr: 'fr', ja: 'ja', 'pt-br': 'pt-BR', 'zh-cn': 'zh-CN' };
  function elegirVoz(lang) {
    const voces = speechSynthesis.getVoices();
    const l = lang.toLowerCase();
    return voces.find((v) => v.lang.toLowerCase() === l)
      || voces.find((v) => v.lang.toLowerCase().startsWith(l.split('-')[0])) || null;
  }
  // importante: con el nivel "avisos" solo se lee lo importante.
  function hablar(texto, importante) {
    if (!texto || !('speechSynthesis' in window)) return;
    if (voz.nivel === 'no' || (voz.nivel === 'avisos' && !importante) || voz.volumen <= 0) return;
    const limpio = String(texto).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}♪♫]/gu, '').replace(/\s+/g, ' ').trim();
    if (!limpio) return;
    try {
      const u = new SpeechSynthesisUtterance(limpio);
      u.lang = LANG_VOZ[T.codigo] || 'es';
      const v = elegirVoz(u.lang);
      if (v) u.voice = v;
      u.volume = voz.volumen;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch { /* sin voz en este sistema */ }
  }
  // Algunas plataformas cargan las voces tarde.
  if ('speechSynthesis' in window) speechSynthesis.getVoices();

  // ---- Ocio y quejas: si no pasa nada, hace cosas solo; si algo le falta, se queja ----

  const OCIO_TRAS_MS = 3 * 60 * 1000;
  const QUEJA_CADA_MS = 8 * 60 * 1000;
  const OCIOS = {
    bostezo: { ms: 3500, cuerpo: 'bostezo', boca: 'bostezo' },
    pelota: { ms: 6500, cuerpo: 'cabecear' },
    silbar: { ms: 5000, boca: 'silbo' },
    estirar: { ms: 3500, cuerpo: 'estirar' },
    mirar: { ms: 4000 },
    vuelta: { ms: 1200, cuerpo: 'vuelta' },
  };
  const QUEJAS = [['saciedad', 'hambre', 'no'], ['limpieza', 'sucio', 'no'], ['energia', 'sueno', 'bostezo'], ['felicidad', 'triste', 'suspiro']];
  let ocioActivo = true;
  let ultimaAccion = Date.now();
  let proxOcio = 0;
  let ocio = null; // { fin, timer, notas }
  const ultimaQueja = {};
  const inicio = Date.now();

  const unaDe = (lista) => (Array.isArray(lista) && lista.length ? lista[Math.floor(Math.random() * lista.length)] : '');
  const globoVisible = () => !$('globo').classList.contains('oculto');

  function terminarOcio() {
    if (!ocio) return;
    clearTimeout(ocio.timer);
    clearInterval(ocio.notas);
    ocio = null;
    $('cuerpo').classList.remove('bostezo', 'estirar', 'vuelta', 'suspiro', 'cabecear');
    $('pelota').classList.add('oculto');
    document.body.classList.remove('ocio-mirar');
    $('boca').classList.remove('relleno');
    animando = false;
    if (ultimo) cara(ultimo.estado);
  }

  function empezarOcio(tipo) {
    const o = OCIOS[tipo];
    animando = true;
    ocio = { timer: setTimeout(terminarOcio, o.ms) };
    if (o.cuerpo) $('cuerpo').classList.add(o.cuerpo);
    if (o.boca) { $('boca').setAttribute('d', BOCA[o.boca]); $('boca').classList.add('relleno'); }
    if (tipo === 'bostezo') { $('ojos').classList.add('oculto'); $('ojosDormidos').classList.remove('oculto'); }
    if (tipo === 'pelota') $('pelota').classList.remove('oculto');
    if (tipo === 'mirar') document.body.classList.add('ocio-mirar');
    if (tipo === 'silbar') { efecto(['♪', '♫'], 2); ocio.notas = setInterval(() => efecto(['♪', '♫'], 1), 700); }
    const frase = unaDe((T.ocio || {})[tipo]);
    decir(frase);
    hablar(frase, false);
  }

  function quejarse(clave, gesto) {
    ultimaQueja[clave] = Date.now();
    const frase = unaDe((T.quejas || {})[clave]);
    if (gesto === 'no') animar('no', 500);
    else {
      animando = true;
      ocio = { timer: setTimeout(terminarOcio, gesto === 'bostezo' ? 3500 : 2500) };
      $('cuerpo').classList.add(gesto);
      if (gesto === 'bostezo') {
        $('boca').setAttribute('d', BOCA.bostezo); $('boca').classList.add('relleno');
        $('ojos').classList.add('oculto'); $('ojosDormidos').classList.remove('oculto');
      }
    }
    decir(frase);
    hablar(frase, false);
  }

  setInterval(() => {
    if (!ocioActivo || document.hidden || !ultimo || animando || ocio || globoVisible()) return;
    const e = ultimo.estado;
    if (e.durmiendo) return;
    const ahora = Date.now();
    // Quejas: una por vez, cada atributo como mucho cada 8 min, y no apenas se abre la vista.
    if (ahora - inicio > 60000) {
      const bajos = QUEJAS.filter(([attr, clave]) => e[attr] <= 25 && ahora - (ultimaQueja[clave] || 0) >= QUEJA_CADA_MS);
      if (bajos.length) { const [, clave, gesto] = unaDe(bajos); quejarse(clave, gesto); return; }
    }
    if (trabajando || minis.size || ahora - ultimaAccion < OCIO_TRAS_MS || ahora < proxOcio) return;
    proxOcio = ahora + 45000 + Math.random() * 60000;
    empezarOcio(unaDe(Object.keys(OCIOS)));
  }, 5000);

  // ---- Actividad en vivo de Claude Code ----

  const ICONOS = {
    Bash: '💻', PowerShell: '💻', Read: '📖', Edit: '✏️', Write: '📝', NotebookEdit: '📝',
    Grep: '🔎', Glob: '🔎', WebSearch: '🌐', WebFetch: '🌐', Agent: '🤖', Task: '🤖',
    TodoWrite: '📋', Skill: '🧩', ToolSearch: '🧰', Artifact: '🖼️', AskUserQuestion: '❓',
    '(pensando)': '💭', '(escribiendo)': '✍️', '(leyendo)': '👀',
  };
  function infoHerramienta(nombre) {
    const H = T.herramientas || {};
    if (!nombre) return ['🤖', H.esperando || ''];
    const clave = nombre.replace(/^\((.*)\)$/, '$1'); // "(pensando)" -> "pensando"
    if (H[clave]) return [ICONOS[nombre] || '🔧', H[clave]];
    const corto = nombre.startsWith('mcp__') ? nombre.split('__').pop() : nombre;
    return [nombre.startsWith('mcp__') ? '🔌' : '🔧', t('herramientas.otra', { n: corto })];
  }

  // Lugares de los minis dentro de la pantalla (% del ancho y alto).
  const LUGARES = [[15, 72], [85, 72], [12, 45], [88, 45], [30, 82], [70, 82], [20, 21], [80, 21]];
  const TONOS = [0, -28, 30, 55, -50, 80, -80, 110];
  const minis = new Map(); // id -> { el, lugar, pasos }
  let trabajando = false;

  function tonoDe(texto) {
    let h = 0;
    for (const c of String(texto)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return TONOS[h % TONOS.length];
  }

  // Lo que se lee debajo del mini: la descripción corta del agente, o su tipo.
  function rotuloMini(a) {
    const d = String(a.descripcion || '').trim();
    if (d && d.length <= 22) return d;
    return String(a.tipo || 'agente').split(':').pop();
  }

  function crearMini(a) {
    const usados = new Set([...minis.values()].map((m) => m.lugar));
    let lugar = 0;
    while (usados.has(lugar) && lugar < LUGARES.length - 1) lugar++;
    const el = document.createElement('div');
    el.className = 'mini naciendo';
    el.innerHTML = '<svg viewBox="0 0 60 60" aria-hidden="true">'
      + '<g class="solo-sol"><g class="mini-rayos"></g><circle cx="30" cy="31" r="15" class="piel"/></g>'
      + '<g class="solo-ccito"><rect x="17" y="18" width="26" height="25" rx="5" class="cc-cuerpo"/>'
      + '<path d="M18 26 C18 18 24 14 30 14 C36 14 42 18 42 26 Z" class="cc-casco"/></g>'
      + '<ellipse cx="25" cy="29" rx="2.6" ry="3.3" class="tinta"/><ellipse cx="35" cy="29" rx="2.6" ry="3.3" class="tinta"/>'
      + '<path d="M26 36 q4 3 8 0" class="trazo-mini"/></svg>'
      + '<span class="mini-herr"></span><span class="mini-nombre"></span>';
    const rayosMini = el.querySelector('.mini-rayos');
    for (let i = 0; i < 8; i++) {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', '27'); r.setAttribute('y', '8'); r.setAttribute('width', '6'); r.setAttribute('height', '14'); r.setAttribute('rx', '3');
      r.setAttribute('class', 'piel');
      r.setAttribute('transform', `rotate(${i * 45} 30 31)`);
      rayosMini.appendChild(r);
    }
    const [x, y] = LUGARES[lugar];
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.style.setProperty('--tono', tonoDe(a.descripcion || a.tipo) + 'deg');
    el.style.setProperty('--retraso', (Math.random() * 1.5).toFixed(2) + 's');
    el.querySelector('.mini-nombre').textContent = rotuloMini(a);
    el.title = a.descripcion ? `${a.tipo}: ${a.descripcion}` : String(a.tipo);
    $('minis').appendChild(el);
    // Nace en el centro (dentro de la mascota) y sale hacia su lugar.
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('naciendo')));
    efecto(['✨'], 2);
    return { el, lugar, pasos: -1 };
  }

  function volverMini(id) {
    const m = minis.get(id);
    if (!m) return;
    minis.delete(id);
    m.el.classList.add('volviendo'); // vuela al centro y se funde con la mascota
    setTimeout(() => m.el.remove(), 700);
  }

  function pintarActividad(a) {
    trabajando = !!a.trabajando;
    if (trabajando) { ultimaAccion = Date.now(); if (ocio) terminarOcio(); }
    document.body.classList.toggle('trabajando', trabajando);
    pintarBotones();
    $('laptop').classList.toggle('oculto', !trabajando);

    const tarea = $('tarea');
    tarea.hidden = !trabajando;
    if (trabajando) {
      const [icono, texto] = infoHerramienta(a.herramienta);
      $('tareaIcono').textContent = icono;
      const n = a.agentes.length;
      const cuenta = n ? t(n === 1 ? 'ui.minis.uno' : 'ui.minis.varios', { n }) : '';
      $('tareaTexto').textContent = texto + (cuenta ? ` · ${cuenta}` : '');
    }

    const vivos = new Set(a.agentes.map((x) => x.id));
    for (const id of [...minis.keys()]) if (!vivos.has(id)) volverMini(id);
    for (const ag of a.agentes) {
      let m = minis.get(ag.id);
      if (!m) { m = crearMini(ag); minis.set(ag.id, m); }
      const [icono] = infoHerramienta(ag.herramienta || '(pensando)');
      m.el.querySelector('.mini-herr').textContent = icono;
      if (ag.pasos !== m.pasos) {
        m.pasos = ag.pasos;
        m.el.classList.remove('paso'); void m.el.offsetWidth; m.el.classList.add('paso');
      }
    }
    if (ultimo && !animando) cara(ultimo.estado);
  }

  // Mientras trabaja, salen "chispas de código" de la laptop.
  const CODIGO = ['{ }', '</>', ';', '01', '=>', '()', '#', '✓'];
  setInterval(() => {
    if (!trabajando || document.hidden) return;
    const s = document.createElement('span');
    s.className = 'codigo';
    s.textContent = CODIGO[Math.floor(Math.random() * CODIGO.length)];
    s.style.left = 38 + Math.random() * 24 + '%';
    s.style.setProperty('--dx', Math.random() * 50 - 25 + 'px');
    $('efectos').appendChild(s);
    setTimeout(() => s.remove(), 1400);
  }, 650);

  // ---- Menú ☰ ----

  const menu = $('menu');
  const btnMenu = $('btn-menu');
  function abrirMenu(abrir) {
    menu.hidden = !abrir;
    btnMenu.setAttribute('aria-expanded', String(abrir));
    btnMenu.classList.toggle('activo', abrir);
    if (abrir) $('sel-idioma').focus();
  }
  btnMenu.addEventListener('click', (ev) => { ev.stopPropagation(); abrirMenu(menu.hidden); });
  document.addEventListener('click', (ev) => { if (!menu.hidden && !menu.contains(ev.target)) abrirMenu(false); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !menu.hidden) { abrirMenu(false); btnMenu.focus(); } });
  for (const clave of ['idioma', 'dibujo', 'voz']) {
    $('sel-' + clave).addEventListener('change', (ev) => vscode.postMessage({ tipo: 'config', clave, valor: ev.target.value }));
  }
  for (const id of ['modo-tokens', 'modo-tiempo']) {
    $(id).addEventListener('change', (ev) => { if (ev.target.checked) vscode.postMessage({ tipo: 'config', clave: 'modo', valor: ev.target.value }); });
  }

  // ---- Botones y mensajes ----

  document.querySelectorAll('[data-accion]').forEach((b) =>
    b.addEventListener('click', () => {
      vscode.postMessage({ tipo: 'accion', accion: b.dataset.accion });
      if (b.classList.contains('menu-item')) abrirMenu(false);
    })
  );
  $('bicho').addEventListener('click', () => vscode.postMessage({ tipo: 'accion', accion: 'mimo' }));

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (m.tipo === 'estado') pintar(m);
    if (m.tipo === 'reaccion') reaccionar(m);
    if (m.tipo === 'actividad') pintarActividad(m);
    if (m.tipo === 'consultando') {
      const b = $('btn-usage');
      b.disabled = m.activo;
      b.textContent = m.activo ? t('ui.botones.consultando') : t('ui.botones.usage');
    }
  });

  vscode.postMessage({ tipo: 'listo' });
})();
