// Lado de la vista: dibuja a la mascota y le manda las acciones a la extensión.
(function () {
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';

  const BOCA = {
    feliz: 'M88 130 q12 10 24 0',
    abierta: 'M86 126 q14 26 28 0 z',
    triste: 'M88 138 q12 -10 24 0',
    dormida: 'M95 134 q5 3 10 0',
  };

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
    $('animo').textContent = m.animo;
    for (const k of ['saciedad', 'felicidad', 'energia', 'limpieza']) {
      const b = $('b-' + k);
      b.style.width = Math.round(e[k]) + '%';
      b.className = e[k] < 25 ? 'bajo' : e[k] < 50 ? 'medio' : '';
    }
    $('galletas').textContent = e.galletas;
    $('edad').textContent = edad(Date.now() - e.nacimiento);
    const prox = m.etapas.find((et) => et.desde > e.galletas);
    $('proxima').textContent = prox ? `${prox.nombre} en ${prox.desde - e.galletas} 🍪` : 'Ya es grande';
    $('tokens').textContent = m.tokensHoy;

    const lim = m.limites;
    $('limitesLista').hidden = !lim;
    $('limitesVacio').hidden = !!lim;
    for (const [clave, id] of [['cinco', 'l-cinco'], ['semana', 'l-semana']]) {
      const v = lim && lim[clave];
      const b = $(id);
      b.style.width = v ? Math.round(v.pct) + '%' : '0';
      b.className = !v ? '' : v.pct >= 85 ? 'bajo' : v.pct >= 60 ? 'medio' : '';
      $(id + '-txt').textContent = v ? `${Math.round(v.pct)}%` + (v.renueva ? ` · ${v.renueva}` : '') : 's/d';
    }
    $('limitesEdad').textContent = lim && lim.antiguedad ? `dato de ${lim.antiguedad}` : '% usado';
    const panico = m.animo === 'En pánico' || m.animo === 'Sin pilas (límite)';
    document.body.classList.toggle('panico', panico && !e.durmiendo);
    $('tokensRotulo').title = m.modo === 'tokens'
      ? 'Tokens que usó Claude Code hoy. Cuantos más usa, más se cansa.'
      : 'Modo tiempo: los tokens se muestran pero no lo cansan.';

    $('escala').setAttribute('transform', `translate(100 112) scale(${m.etapa.escala}) translate(-100 -112)`);
    $('corona').classList.toggle('oculto', !m.etapa.corona);

    const btnDormir = $('btn-dormir');
    btnDormir.textContent = e.durmiendo ? '☀️ Despertar' : '💤 Dormir';
    document.body.classList.toggle('noche', e.durmiendo);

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
  }

  function cara(e, forzada) {
    const estres = ultimo && ['Estresado', 'En pánico', 'Sin pilas (límite)'].includes(ultimo.animo);
    const triste = e.felicidad < 30 || e.saciedad < 25 || estres;
    const modo = forzada || (e.durmiendo ? 'dormida' : triste ? 'triste' : 'feliz');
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
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h} h ${min % 60} min`;
    return `${Math.floor(h / 24)} d ${h % 24} h`;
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
    c.classList.remove('comer', 'saltar', 'mimo', 'no', 'crecer', 'agotado');
    void c.getBoundingClientRect();
    c.classList.add(clase);
    setTimeout(() => c.classList.remove(clase), ms);
  }

  function reaccionar(r) {
    const e = ultimo ? ultimo.estado : null;
    animando = true;
    const terminar = (ms) => setTimeout(() => { animando = false; if (e) cara(ultimo.estado); }, ms);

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
      case 'crecer':
        cara(ultimo.estado, 'contenta'); animar('crecer', 1200); efecto(['🎉', '✨', '⭐'], 7); break;
      case 'dormir':
        break;
      case 'no':
        animar('no', 500); break;
      case 'agotado':
        cara(ultimo.estado, 'triste'); $('gota').classList.remove('oculto');
        animar('agotado', 1200); efecto(['💦', '😮‍💨'], 3); break;
    }
    decir(r.msg);
    terminar(1000);
  }

  document.querySelectorAll('[data-accion]').forEach((b) =>
    b.addEventListener('click', () => vscode.postMessage({ tipo: 'accion', accion: b.dataset.accion }))
  );
  $('bicho').addEventListener('click', () => vscode.postMessage({ tipo: 'accion', accion: 'mimo' }));

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (m.tipo === 'estado') pintar(m);
    if (m.tipo === 'reaccion') reaccionar(m);
    if (m.tipo === 'consultando') {
      const b = $('btn-usage');
      b.disabled = m.activo;
      b.textContent = m.activo ? '⏳ Consultando...' : '🔄 Consultar /usage';
    }
  });

  vscode.postMessage({ tipo: 'listo' });
})();
