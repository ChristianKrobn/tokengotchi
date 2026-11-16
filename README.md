# Claudegotchi

Una mascota virtual naranja, con forma de chispa, que vive en la barra lateral de VS Code. Funciona como un tamagotchi: tiene hambre, sueño y ganas de jugar, y se pone contenta cuando le das galletas.

## Cómo se juega

Abrí el ícono de la chispa en la barra de actividades (a la izquierda) o hacé clic en `🍪 Chispita` en la barra de estado.

| Indicador | Baja con el tiempo | Cómo subirlo |
|---|---|---|
| 🍪 Saciedad | 8 puntos por hora | Dar galleta (+18) |
| ❤️ Felicidad | 5 por hora; más rápido si tiene hambre o está sucio | Jugar (+15), galletas, mimos (clic sobre la mascota), guardar archivos |
| ⚡ Energía | 4 por hora despierto | Dormir (+20 por hora, se despierta solo al llenarse) |
| ✨ Limpieza | 3 por hora y 7 por cada galleta (migas) | Limpiar |

- Si está llena, no quiere más galletas y se enoja un poco.
- Sin energía no puede jugar.
- Mientras duerme no come ni juega, pero se lo puede limpiar.
- Sigue viviendo aunque cierres VS Code: al volver, se descuenta el tiempo que pasó (como mucho 48 horas).

### Los tokens lo cansan

En el modo `tokens` (el predeterminado), lo que más desgasta a la mascota es lo que trabaja Claude Code. Cada 20 segundos la extensión lee las transcripciones locales de Claude Code (`~/.claude/projects/**/*.jsonl`) y suma el campo `usage` de cada respuesta nueva. Solo lee esos números: no guarda ni manda a ningún lado el contenido de las conversaciones.

- **Esfuerzo** = entrada + escritura de caché + salida × 5 + lectura de caché × 0,1. La salida pesa más porque es lo que Claude "piensa y escribe"; releer el caché es barato.
- Cada `tokensPorPunto` de esfuerzo (40.000 por defecto) le saca **1 de energía, 0,66 de saciedad y 0,5 de felicidad**. Si trabaja con menos de 20 de energía, la felicidad baja el doble.
- Una sesión larga de programación ronda los 400.000–500.000 de esfuerzo: unos 12 puntos de energía.
- Si está durmiendo y Claude se pone a laburar, se despierta (y no le gusta).
- El paso del tiempo sigue contando, pero a un cuarto de la velocidad normal. Dormir recupera energía igual que antes.
- La primera vez no cuenta la historia vieja: arranca desde el momento en que instalaste la extensión. Lo que se use con VS Code cerrado se descuenta al volver a abrirlo.

Para volver al tamagotchi clásico, poné `claudegotchi.modo` en `tiempo`.

### Los límites de 5 h y de la semana lo estresan

Anthropic no publica cuántos tokens tiene cada plan, pero Claude Code sí informa el **porcentaje usado** de la sesión de 5 horas y del límite semanal (planes Pro, Max y Ultra). La mascota lo usa así:

| % usado | Ánimo |
|---|---|
| 5 h ≥ 60 % o semana ≥ 75 % | Estresado 😬 |
| 5 h ≥ 85 % o semana ≥ 90 % | En pánico 😱 (tiembla) |
| 100 % en cualquiera | Sin pilas (límite) |

- Cuanto más cerca del límite, más tristeza le da cada token (hasta el doble).
- Cuando la sesión de 5 h se renueva, se recupera: +30 de energía y +10 de felicidad.
- Al pasar el 80 % de la sesión o de la semana, te avisa con una notificación que dice cuándo se renueva.
- El panel muestra las dos barras con la hora de renovación, y la barra de estado de VS Code muestra el % de la sesión.

**De dónde salen los datos**

1. **`/usage` desde la mascota** (la fuente principal). El botón **🔄 Consultar /usage** del panel, o el comando "Claudegotchi: Consultar límites (/usage)", ejecuta `claude -p --no-session-persistence /usage`. Es un comando local de Claude Code: no le pregunta nada al modelo, así que no gasta tokens, y no deja archivos de sesión. Además se consulta solo cada 15 minutos mientras la ventana de VS Code está activa (`claudegotchi.consultarUsageCadaMin`; 0 = solo a mano).
2. **La barra de estado de Claude Code** (`statusline.js`). Claude Code le pasa los porcentajes en cada respuesta, y el script los guarda en `~/.claude/claudegotchi/limites.json`. Se configura en `~/.claude/settings.json`:

   ```json
   "statusLine": {
     "type": "command",
     "command": "node \"<carpeta-del-repo>/statusline.js\""
   }
   ```

   En la terminal muestra `🍪 Chispita 😄 · 5h 42% (renueva 18:30) · semana 18% (lun 13:00)`. Ojo: el panel de Claude Code dentro de VS Code no parece ejecutarla; se actualiza cuando usás Claude Code desde una terminal.
3. **Respaldo:** la copia que Claude Code guarda en `~/.claude.json` (`cachedUsageUtilization`, no documentada). Se usa si es más nueva que la anterior, y el panel avisa qué tan vieja es ("dato de hace 3 h").

### Etapas

Crece según las galletas que comió: **Chispita** (0) → **Chispa** (10) → **Claude** (40) → **Gran Claude** (100, con corona).

### Comandos

Desde la paleta (`Ctrl+Shift+P`), buscá "Claudegotchi": dar galleta, jugar, dormir, limpiar, abrir y empezar de cero.

### Ajustes

- `claudegotchi.modo`: `tokens` (lo cansa el uso de Claude Code) o `tiempo` (solo el reloj).
- `claudegotchi.tokensPorPunto`: cuánto esfuerzo cuesta 1 punto de energía. Más bajo = se cansa más rápido.
- `claudegotchi.carpetaClaude`: carpeta de datos de Claude Code, si no es `~/.claude`.
- `claudegotchi.avisos`: notificaciones cuando tiene hambre, sueño o migas (por defecto, activado).
- `claudegotchi.premiarAlGuardar`: guardar archivos lo pone contento, como mucho una vez cada 5 minutos (por defecto, activado).

## Instalar

```powershell
npm test
npx --yes @vscode/vsce package --allow-missing-repository
code --install-extension claudegotchi-0.4.0.vsix
```

Después recargá la ventana (`Developer: Reload Window`).

Para desarrollar: abrí esta carpeta en VS Code y apretá `F5`, que abre una ventana de prueba con la extensión cargada.

## Estructura

- `extension.js`: el estado, el reloj de la mascota, los comandos y la barra de estado.
- `media/gotchi.js` y `media/gotchi.css`: la vista con el dibujo y las animaciones.
- `tokens.js`: el lector del uso de tokens de Claude Code.
- `limites.js`: lee los % de 5 h y semana; escribe `mascota.json` para la barra de estado.
- `usage.js`: ejecuta `claude -p /usage` y lee su salida.
- `statusline.js`: la barra de estado de Claude Code (fuera del paquete; se ejecuta desde esta carpeta).
- `test/`: pruebas (`node test/logica.test.js`, `node test/tokens.test.js`, `node test/limites.test.js`).
- `web/galletas.html`: la primera versión, como página web suelta.

## Extra: skills y agentes de git para Claude Code

Lo más mencionado en noviembre de 2026. Las cifras salen de sitios de terceros y conviene verificarlas en GitHub.

- **caveman-commit**: mensajes de commit ultracortos; la skill de git más instalada según [claudeskills.info](https://claudeskills.info/best/git-skills/).
- **Resolving Merge Conflicts** y **Git Guardrails**: resolver conflictos y evitar que el agente se saltee hooks o la firma GPG.
- **fvadicamo/dev-agent-skills**: commits con Conventional Commits, creación de PRs y manejo de reviews.
- **VoltAgent/awesome-claude-code-subagents**, **wshobson/agents**, **0xfurai/claude-code-subagents**: colecciones grandes de subagentes.
- **hesreallyhim/awesome-claude-code**: lista curada para explorar.
- Ya incluidos en Claude Code: `/code-review`, `/security-review` y `/simplify`.
