# Próximos pasos

Estado al 14/12/2026: **Tokengotchi 0.10.0 lista para subir** (la 0.9.0 está publicada y aprobada) en el [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=krobn.tokengotchi). Incluye lo de la 0.8.2, que nunca salió sola al Marketplace.

## Inmediato

- [x] La 0.8.1 pasó la verificación y el GIF se ve arriba de la página del Marketplace.
- [x] 0.8.2: nuevo balance del modo `tokens` (energía −0,5, saciedad −1,5, felicidad −0,4 por punto; dormir +40/h; descanso +10/h con Claude sin trabajar; sesión renovada +40) y lectura de `/usage` más tolerante.
- [x] 0.9.0: dibujos (sol o CCito), voz opcional y vida propia (ocio y quejas). La voz se probó en VS Code con Windows.
- [ ] 0.10.0: etapas que cambian el dibujo, OmegaTokenmon secreta (500 galletas + 30 días de cuidado), mal humor, botones grises mientras trabaja, pista de mimos y arreglo de cuotas de la barra. Falta subir el .vsix al Marketplace.
- [ ] **Crédito de CCito**: hoy dice "un colaborador", sin nombre, porque todavía no dio su OK. Si lo da, poner el nombre en el `CHANGELOG` (y donde corresponda) en la próxima versión.
- [ ] **Resto del parche CCito** (`Downloads\CCito.patch`): el arreglo de `statusline.js` entró en la 0.10.0; falta decidir el refactor de las reglas a `reglas.js`/`reglas.json`. La mascota de escritorio y el chat con `claude -p` quedan afuera.
- [ ] Probar la voz en Mac y Linux (usa `speechSynthesis` de la vista; si no anda, plan B: voz del sistema desde la extensión).
- [ ] Probar el balance nuevo un par de días y ajustar si hace falta (`DESGASTE_TOKENS` y `RITMO` en `extension.js`, o el ajuste `tokengotchi.tokensPorPunto`).
- [ ] **Cuenta del trabajo: `/usage` no anda bien.** Falta ver qué devuelve ahí:
  - en esa cuenta, correr `claude -p --no-session-persistence /usage` y guardar la salida (tapando el nombre de la empresa);
  - anotar qué muestra la mascota: mensaje de error, barras en "s/d" o números que no coinciden;
  - con eso, adaptar `parsearUsage` en `usage.js` y sumar una prueba en `test/usage.test.js` con esa salida.
  - Posibles causas: plan Team/Enterprise con otro formato (por ejemplo gasto en dólares en vez de %), sin límite semanal, o el `claude` de esa cuenta en otra ruta (`tokengotchi.rutaClaude`).
- [ ] **Usage credits (extra usage) bloqueados en la cuenta del trabajo**: los habilita o bloquea el administrador de la organización; la extensión no los usa ni los puede activar. Idea: si `/usage` informa que están bloqueados, mostrarlo en el panel ("créditos bloqueados por tu organización").
- [ ] Cuando se resuelva lo de la cuenta del trabajo: sacarlo en una versión nueva (ciclo de abajo).

## Publicación

- [ ] **Open VSX** (para Cursor, VSCodium y otros editores): cuenta en <https://open-vsx.org> con GitHub, firmar el acuerdo de publicador, generar un token y correr `npx ovsx create-namespace krobn -p <token>` (una vez) y `npx ovsx publish tokengotchi-<versión>.vsix -p <token>`. Detalle en [PUBLICAR.md](PUBLICAR.md).
- [ ] **Publicar desde la terminal** (opcional): el token sale de <https://dev.azure.com> (Azure DevOps, *no* el portal de Azure, que rechaza cuentas personales). *User settings → Personal access tokens*, "All accessible organizations", permiso **Marketplace → Manage**. Después `npx @vscode/vsce login krobn` y `npx @vscode/vsce publish`. Mientras tanto, subir el `.vsix` a mano con **Update** en el panel del publicador funciona igual.

## Funciones

- [ ] **Otras IAs**: el nombre ya es general, pero hoy solo lee Claude Code. Para sumar otra herramienta hace falta:
  - un lector de su historial local (equivalente a `tokens.js`), que genere los mismos eventos (`prompt`, `herramienta`, `agenteNuevo`, `resultado`, `finTurno`, `tokens`);
  - si tiene límites de uso, un lector de esos límites (equivalente a `usage.js` / `limites.js`);
  - un ajuste para elegir qué herramientas seguir.
- [x] **Mientras trabaja solo come**: con Claude trabajando, jugar, dormir, limpiar y mimar responden "ahora no, estoy laburando"; las galletas sí.
- [x] **Mal humor si lo despiertan por una tarea**: si está durmiendo y lo despierta una tarea de Claude (no el botón Despertar), que se ponga de mal humor un rato (ánimo propio, frase y cara de enojado; quizás baja un poco la felicidad).
- [ ] Ideas sueltas: evoluciones alternativas según cómo se use (más agentes, más tokens, más galletas), logros, resumen semanal de tokens, sonidos opcionales (además de la voz), más dibujos de fábrica.

## Robustez (puntos frágiles conocidos)

- **`/usage`**: se lee el texto en inglés ("Current session: 12% used · resets …"). Si Claude Code cambia el formato, los límites dejan de actualizarse y aparece un aviso. Revisar `parsearUsage` en `usage.js` y sus pruebas.
- **Barra de estado**: el panel de Claude Code dentro de VS Code no ejecuta `statusLine`; ese camino solo sirve con Claude Code en una terminal.
- **Turnos cortados con Esc**: Claude no avisa que terminó; la mascota deja de "trabajar" sola a los 90 s sin novedades.
- **Nombres de los minis**: se muestra la descripción del agente si tiene hasta 22 caracteres; si no, el tipo.

## Mantenimiento

- **Carpeta local**: el proyecto sigue en `Proyectos\ClaudeGotchi` porque `~/.claude/settings.json` (`statusLine`) apunta a `statusline.js` ahí. Si se renombra la carpeta, actualizar esa ruta.
- **Ciclo de cada versión**:
  1. `npm test`
  2. subir `version` en `package.json` y anotar en `CHANGELOG.md`
  3. `npx @vscode/vsce package`
  4. commit, `git tag -a vX.Y.Z` y `git push origin main vX.Y.Z`
  5. subir el `.vsix` con **Update** en <https://marketplace.visualstudio.com/manage/publishers/krobn>
- **Imágenes**: si cambia la vista, `npm run capturas` (ícono y capturas) y `npm run gif` (GIF animado). El GIF tiene que estar en GitHub antes de subir la versión al Marketplace, porque la página lo toma de ahí.
