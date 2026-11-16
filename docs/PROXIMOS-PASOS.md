# Próximos pasos

Estado al 16/11/2026: **Tokengotchi 0.8.1 publicado** en el [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=krobn.tokengotchi). La **0.8.2** está en GitHub y armada (`tokengotchi-0.8.2.vsix`), pero **sin publicar en el Marketplace**: la idea es esperar a resolver la cuenta del trabajo y sacar todo en una sola versión.

## Inmediato

- [x] La 0.8.1 pasó la verificación y el GIF se ve arriba de la página del Marketplace.
- [x] 0.8.2: nuevo balance del modo `tokens` (energía −0,5, saciedad −1,5, felicidad −0,4 por punto; dormir +40/h; descanso +10/h con Claude sin trabajar; sesión renovada +40) y lectura de `/usage` más tolerante.
- [ ] Probar el balance nuevo un par de días y ajustar si hace falta (`DESGASTE_TOKENS` y `RITMO` en `extension.js`, o el ajuste `tokengotchi.tokensPorPunto`).
- [ ] **Cuenta del trabajo: `/usage` no anda bien.** Falta ver qué devuelve ahí:
  - en esa cuenta, correr `claude -p --no-session-persistence /usage` y guardar la salida (tapando el nombre de la empresa);
  - anotar qué muestra la mascota: mensaje de error, barras en "s/d" o números que no coinciden;
  - con eso, adaptar `parsearUsage` en `usage.js` y sumar una prueba en `test/usage.test.js` con esa salida.
  - Posibles causas: plan Team/Enterprise con otro formato (por ejemplo gasto en dólares en vez de %), sin límite semanal, o el `claude` de esa cuenta en otra ruta (`tokengotchi.rutaClaude`).
- [ ] **Usage credits (extra usage) bloqueados en la cuenta del trabajo**: los habilita o bloquea el administrador de la organización; la extensión no los usa ni los puede activar. Idea: si `/usage` informa que están bloqueados, mostrarlo en el panel ("créditos bloqueados por tu organización").
- [ ] Después de lo anterior: subir `version`, actualizar `CHANGELOG.md`, armar el `.vsix` y publicarlo con **Update** en el panel del publicador.

## Publicación

- [ ] **Open VSX** (para Cursor, VSCodium y otros editores): cuenta en <https://open-vsx.org> con GitHub, firmar el acuerdo de publicador, generar un token y correr `npx ovsx create-namespace krobn -p <token>` (una vez) y `npx ovsx publish tokengotchi-<versión>.vsix -p <token>`. Detalle en [PUBLICAR.md](PUBLICAR.md).
- [ ] **Publicar desde la terminal** (opcional): el token sale de <https://dev.azure.com> (Azure DevOps, *no* el portal de Azure, que rechaza cuentas personales). *User settings → Personal access tokens*, "All accessible organizations", permiso **Marketplace → Manage**. Después `npx @vscode/vsce login krobn` y `npx @vscode/vsce publish`. Mientras tanto, subir el `.vsix` a mano con **Update** en el panel del publicador funciona igual.

## Funciones

- [ ] **Otras IAs**: el nombre ya es general, pero hoy solo lee Claude Code. Para sumar otra herramienta hace falta:
  - un lector de su historial local (equivalente a `tokens.js`), que genere los mismos eventos (`prompt`, `herramienta`, `agenteNuevo`, `resultado`, `finTurno`, `tokens`);
  - si tiene límites de uso, un lector de esos límites (equivalente a `usage.js` / `limites.js`);
  - un ajuste para elegir qué herramientas seguir.
- [ ] Ideas sueltas: evoluciones alternativas según cómo se use (más agentes, más tokens, más galletas), logros, resumen semanal de tokens, sonidos opcionales.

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
