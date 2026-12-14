# Tokengotchi

Read in English: [README.md](README.md)

> No está afiliado, avalado ni patrocinado por Anthropic. "Claude" es una marca registrada de Anthropic.

**Una mascota estilo tamagotchi que vive de los tokens de tu IA.** Vive en la barra lateral de VS Code y hoy funciona con **Claude Code** (más adelante pueden sumarse otras herramientas de IA).

Dale galletas, jugá con ella, mandala a dormir y sacale las migas. Crece a medida que come, se cansa cuando Claude Code gasta tokens, se estresa cuando te acercás a los límites del plan y sigue a Claude Code en vivo mientras trabaja.

<p align="center">
  <img src="images/demo.gif" width="360" alt="Tokengotchi come una galleta, evoluciona a Tokenmon, trabaja con la laptop mientras salen dos minis (uno por agente) que después vuelven, y festeja">
</p>

<p align="center">
  <img src="images/trabajando.png" width="260" alt="Tokengotchi trabajando: laptop, cartel de la herramienta y tres minis, uno por agente">
  <img src="images/mascota.png" width="260" alt="Tokengotchi tranquilo, con sus indicadores y los límites de 5 h y semana">
  <img src="images/menu.png" width="260" alt="El menú ☰, en japonés">
</p>

## Funciones

- 🍪 **Cuidados clásicos**: galletas, jugar, dormir y limpiar, con cuatro indicadores y un ánimo.
- 🌱 **Cuatro etapas** según las galletas que comió, al estilo Digimon: Bitmon → Tokenmon → Promptmon → MegaTokenmon con corona. Cada etapa cambia el dibujo, no solo el tamaño, y al evolucionar hay un destello. Y hay una quinta etapa secreta para quien de verdad lo cuida.
- 😮‍💨 **Cansancio por tokens**: el uso de tokens de Claude Code (leído de las transcripciones locales) le baja la energía.
- 😱 **Estrés por límites**: la sesión de 5 horas y el límite semanal lo estresan y después lo ponen en pánico.
- 💻 **Actividad de Claude Code en vivo**: laptop, cartel con la herramienta y chispas de código mientras Claude trabaja.
- 🐣 **Minis para los subagentes**: sale un "mini" por cada subagente y vuelve a fundirse cuando termina.
- 🔔 **Avisos** cuando tiene hambre, sueño o migas, y al llegar al 80 % de un límite.
- 💾 **Premio al guardar**: guardar archivos lo pone contento (como mucho una vez cada 5 minutos).
- 📊 **Ítem en la barra de estado** con nombre, cara y % de la sesión de 5 h; gira mientras Claude trabaja.
- 🎨 **Dos dibujos** para elegir: el sol naranja de siempre o CCito, un cuadradito verde agua con casco de luces.
- 🔊 **Voz opcional** (apagada de entrada): lee en voz alta lo que dice, o solo lo importante, con la voz del sistema.
- 😠 **Ánimos con motivo**: si lo despierta una tarea de Claude y no el botón, queda malhumorado un rato (una galleta se lo pasa). Mientras Claude trabaja solo acepta galletas, y el resto de los botones se apagan para que se entienda por qué.
- 🥱 **Vida propia**: si pasa un rato sin nada que hacer, bosteza, juega con la pelota, silba o se estira; y se queja cuando algo le falta.
- 🌐 **6 idiomas**, incluidos los comandos y ajustes de VS Code.
- ☰ **Menú** en el panel para idioma, modo, dibujo, voz, límites, ajustes y empezar de cero.

## Cómo funciona

Abrí el ícono de la chispa en la barra de actividades, o hacé clic en el ítem de Tokengotchi en la barra de estado. La mascota sigue viviendo aunque cierres VS Code: cuando volvés, se descuenta el tiempo que pasó (como mucho 48 horas).

### Indicadores y galletas

Todos los indicadores van de 0 a 100.

| Indicador | Baja | Cómo subirlo |
|---|---|---|
| 🍪 Saciedad | 8 por hora | Galleta (+18) |
| ❤️ Felicidad | 5 por hora; más rápido si tiene hambre o está sucio | Jugar (+15), galleta (+6), clic sobre la mascota (+2), guardar un archivo (+2), limpiar (+3) |
| ⚡ Energía | Modo `tokens`: solo los tokens de Claude Code. Modo `tiempo`: 4 por hora despierto y 12 por jugar | Dormir (+40 por hora; se despierta solo al llenarse); descansar mientras Claude no trabaja (+10 por hora, modo `tokens`); renovación de la sesión de 5 h (+40) |
| ✨ Limpieza | 3 por hora y 7 por galleta (migas) | Limpiar (vuelve a 100) |

- Si está llena (saciedad ≥ 95), no quiere más galletas y se enoja un poco.
- Con menos de 15 de energía no quiere jugar.
- Mientras Claude trabaja solo acepta galletas: jugar, dormir, limpiar y los mimos esperan a que termine la tarea. Esos botones se ven apagados mientras trabaja.
- Para mimarlo, hacé clic sobre él (al pasar el mouse aparece la pista).
- Si lo despierta una tarea de Claude (y no el botón Despertar), queda malhumorado 15 minutos y pierde un poco de felicidad. Una galleta le pasa el enojo.
- En modo `tokens`, el tiempo baja la saciedad, la felicidad y la limpieza a un cuarto de la velocidad, y jugar solo cuesta 3 de saciedad.
- Mientras duerme no come ni juega, pero se lo puede limpiar.

### Etapas

| Etapa | Galletas comidas |
|---|---|
| 🥚 Bitmon | 0 |
| 🔹 Tokenmon | 10 |
| 💬 Promptmon | 40 |
| 👑 MegaTokenmon (con corona) | 100 |
| ❓ OmegaTokenmon | ??? |

Cada etapa tiene su propio dibujo, en los dos:

| Etapa | Sol | CCito |
|---|---|---|
| Bitmon | Redondito, con muñones y ojos grandes | Sin casco, con una antenita de luz |
| Tokenmon | Rayos cortos | Casco liso |
| Promptmon | Rayos más largos que brillan | Casco con luces de colores |
| MegaTokenmon | Corona y aura dorada que late | Cresta de luz, corona y aura |
| OmegaTokenmon | ??? | ??? |

OmegaTokenmon es un secreto. No alcanza con galletas: hace falta dedicación de verdad, día tras día. Cuando tu mascota llega a MegaTokenmon, el panel te dice qué le falta.

<p align="center">
  <img src="images/etapas.png" width="640" alt="Las etapas de los dos dibujos, el sol arriba y CCito abajo, de Bitmon a MegaTokenmon, y la secreta OmegaTokenmon como silueta negra con un signo de pregunta">
</p>

Los nombres de las etapas están traducidos en cada idioma.

### Cansancio por tokens

En el modo `tokens` (el predeterminado), lo que más cansa a la mascota es lo que trabaja Claude Code. La extensión lee las transcripciones locales de Claude Code (`~/.claude/projects/**/*.jsonl`) y suma los números de `usage` de cada respuesta nueva.

```
esfuerzo = entrada + escritura de caché + salida × 5 + lectura de caché × 0,1
```

- Cada `tokengotchi.tokensPorPunto` de esfuerzo (**40.000** por defecto) le saca **0,5 de energía, 1,5 de saciedad y 0,4 de felicidad**.
- Si trabaja con menos de 20 de energía, la felicidad baja el doble. Cuanto más cerca estás de un límite del plan, más tristeza le da cada token (hasta el doble).
- Si Claude se pone a laburar mientras duerme, se despierta (y no le gusta).
- La primera vez no cuenta la historia vieja: arranca desde que instalaste la extensión. Lo que se use con VS Code cerrado se descuenta al volver a abrirlo.

Para el tamagotchi clásico, donde solo el tiempo baja los indicadores, poné `tokengotchi.modo` en `tiempo`.

### Límites del plan y ánimo

Claude Code informa el **porcentaje usado** de la sesión de 5 horas y del límite semanal (planes Pro, Max y Ultra). La mascota reacciona así:

| Ánimo | Sesión de 5 h | Semana |
|---|---|---|
| Estresado 😬 | ≥ 60 % | ≥ 75 % |
| En pánico 😱 (tiembla) | ≥ 85 % | ≥ 90 % |
| Sin pilas | 100 % | 100 % |

- Cuando la sesión de 5 h se renueva, se recupera: +40 de energía y +10 de felicidad.
- Al pasar el 80 % de la sesión o de la semana, te avisa con una notificación que dice cuándo se renueva.
- El panel muestra las dos barras con la hora de renovación; la barra de estado muestra el % de la sesión.

**De dónde salen los datos**

1. **`/usage`** (la fuente principal). El botón 🔄, el menú ☰ o el comando *Consultar límites (/usage)* ejecutan `claude -p --no-session-persistence /usage`. Es un comando local de Claude Code: no le pregunta nada al modelo, no gasta tokens y no deja archivos de sesión. Además se consulta solo cada 15 minutos mientras la ventana de VS Code está activa (`tokengotchi.consultarUsageCadaMin`, `0` = solo a mano).
2. **La statusLine de Claude Code** (opcional, ver [más abajo](#configurar-la-statusline-opcional)). Claude Code le pasa los porcentajes al script en cada respuesta.
3. **Respaldo**: la copia que Claude Code guarda en `~/.claude.json` (no documentada). Se usa si es más nueva, y el panel avisa qué tan vieja es.

## Actividad de Claude Code en vivo

La mascota mira las transcripciones de Claude Code mientras se escriben (vigilando los archivos y con una lectura rápida de las sesiones activas cada 1,5 s), así que reacciona a lo que pasa en la terminal o en el panel de Claude Code:

- 💪 **Le mandás un pedido**: se prepara para laburar. Si estaba durmiendo, se despierta.
- 💻 **Claude está trabajando**: saca una laptop, tipea, gira los rayos y le salen chispas de código. Un **cartel** abajo dice qué está haciendo: ejecutando un comando, leyendo, editando, buscando, en la web, pensando…
- 🐣 **Claude lanza un subagente**: sale un **mini Tokengotchi** con la descripción corta del agente (o su tipo). Cada mini tiene su color, salta cada vez que su agente usa una herramienta y muestra cuál.
- 📦 **El subagente termina**: el mini vuelve volando y se funde con la mascota. Los agentes en segundo plano vuelven cuando terminan de verdad.
- 😬 **Algo falla**: se preocupa.
- 🎉 **Fin del turno**: festeja con un resumen (herramientas usadas, minis y tokens). Si fue pesado, transpira.
- 🔄 **Barra de estado**: un ícono girando mientras Claude trabaja, más la cantidad de minis activos.

## Comandos

Todos están en la paleta de comandos, bajo **Tokengotchi**.

| Comando | Qué hace | También en |
|---|---|---|
| Abrir mascota | Enfoca la vista de la mascota | Ítem de la barra de estado |
| Dar galleta | Le da una galleta | Barra del panel, botón del panel |
| Jugar | Juega con la mascota | Menú `···`, botón del panel |
| Dormir / despertar | Lo manda a dormir o lo despierta | Menú `···`, botón del panel |
| Limpiar migas | Lo limpia | Menú `···`, botón del panel |
| Consultar límites (/usage) | Ejecuta `claude -p /usage` y actualiza los límites | Barra del panel, menú ☰, botón del panel |
| Cambiar idioma | Selector de idioma | Barra del panel, menú ☰ |
| Abrir ajustes | Abre los ajustes de la extensión | Barra del panel, menú ☰ |
| Empezar de cero | Reinicia la mascota (pide confirmación) | Menú `···`, menú ☰ |

## Ajustes

| Ajuste | Predeterminado | Descripción |
|---|---|---|
| `tokengotchi.idioma` | `auto` | Idioma de la mascota: `auto`, `es`, `en`, `zh-cn`, `pt-br`, `fr`, `ja`. `auto` usa el idioma de VS Code. |
| `tokengotchi.modo` | `tokens` | Qué baja los indicadores: `tokens` (el uso de Claude Code) o `tiempo` (solo el reloj, clásico). |
| `tokengotchi.tokensPorPunto` | `40000` | Tokens de esfuerzo por punto de desgaste: 0,5 de energía, 1,5 de saciedad y 0,4 de felicidad (mínimo 1000). Más bajo = se cansa más rápido. |
| `tokengotchi.consultarUsageCadaMin` | `15` | Minutos entre consultas automáticas a `/usage`, solo con la ventana activa. `0` = solo a mano. |
| `tokengotchi.rutaClaude` | `""` | Ruta al ejecutable de Claude Code. Vacío = `~/.local/bin/claude` o el que esté en el PATH. |
| `tokengotchi.carpetaClaude` | `""` | Carpeta de datos de Claude Code. Vacío = `CLAUDE_CONFIG_DIR` o `~/.claude`. |
| `tokengotchi.avisos` | `true` | Notificaciones cuando tiene hambre, sueño o migas. |
| `tokengotchi.premiarAlGuardar` | `true` | Guardar archivos lo pone contento (como mucho una vez cada 5 minutos). |
| `tokengotchi.dibujo` | `sol` | Cómo se ve: `sol` (el sol naranja) o `ccito` (cuadradito verde agua con casco de luces). |
| `tokengotchi.voz` | `no` | Leer en voz alta lo que dice: `no`, `avisos` (solo cuando Claude termina una tarea larga, se cansa o se acercan los límites) o `todo`. |
| `tokengotchi.vozVolumen` | `70` | Volumen de la voz, de 0 a 100. |
| `tokengotchi.ocio` | `true` | Animaciones cuando está sin nada que hacer (bostezo, pelota, silbido...) y quejas cuando algo le falta. |

## Idiomas

Español, English, 简体中文, Português (Brasil), Français y 日本語. Con `tokengotchi.idioma` en `auto`, la mascota usa el idioma de VS Code; si no hay traducción para ese idioma, usa inglés. Los comandos y los ajustes también están traducidos.

## Privacidad

- Todo corre en tu máquina. **No se manda nada a ningún lado.**
- De las transcripciones de Claude Code lee solo los números de uso, los tipos de evento y los nombres de herramientas y agentes (más la descripción corta del agente, para el rótulo del mini). **Nunca lee ni guarda el contenido de las conversaciones.**
- Para consultar los límites ejecuta tu CLI local `claude` con `/usage`, que no gasta tokens.
- Escribe dos archivitos en `~/.claude/tokengotchi/` (`limites.json` con los porcentajes y `mascota.json` con el nombre y la cara de la mascota para la statusLine).

## Configurar la statusLine (opcional)

Si usás Claude Code en una terminal, `statusline.js` muestra la mascota y los límites en la barra de estado de Claude Code, y en cada respuesta guarda los porcentajes para la extensión. Necesita Node.js en el PATH.

Agregá esto a `~/.claude/settings.json`:

```json
"statusLine": {
  "type": "command",
  "command": "node \"<carpeta-de-la-extension-o-del-repo>/statusline.js\""
}
```

`statusline.js` viene dentro de la extensión, pero el nombre de la carpeta instalada incluye la versión y cambia con cada actualización; apuntar a una copia del repositorio es más estable.

La línea se ve así: `🍪 Claude 😄 · 5h 42% (renueva 18:30) · semana 18% (lun 13:00)`.

## Requisitos

- VS Code **1.85** o más nuevo.
- **Claude Code** instalado (para el cansancio por tokens, la actividad en vivo y `/usage`).
- Los límites necesitan un plan **Pro, Max o Ultra**.

## Limitaciones conocidas

- El panel de Claude Code dentro de VS Code no parece ejecutar la statusLine; solo se actualiza cuando usás Claude Code desde una terminal. `/usage` y la copia de `~/.claude.json` funcionan igual.
- La salida de `/usage` se lee de su texto en inglés. Si Claude Code lo cambia, la consulta puede dejar de andar.
- Un turno interrumpido no tiene evento de fin: la mascota deja de "trabajar" después de 90 segundos sin actividad.
- La voz usa las voces instaladas en tu sistema y solo habla con el panel de la mascota abierto. Si no hay una voz en tu idioma, puede usar otra o quedarse callada.

## Contribuir traducciones

1. Copiá `i18n/es.json` a `i18n/<código>.json` y `package.nls.es.json` a `package.nls.<código>.json`.
2. Traducí solo los valores. Dejá las claves y los `{marcadores}` (`{n}`, `{tipo}`, …) tal cual, y poné tu código en `meta.codigo`.
3. Sumá el código a la lista de idiomas de `idioma.js` y al `enum` de `tokengotchi.idioma` en `package.json`.
4. Corré `node scripts/validar-i18n.js <código>`.

El español es la base: lo que falte en una traducción sale en español.

## Desarrollo

```bash
npm test                     # pruebas + chequeo de traducciones
npx @vscode/vsce package     # arma el .vsix
```

Abrí la carpeta en VS Code y apretá **F5**: se abre una ventana de prueba con la extensión cargada.

## Licencia

[MIT](LICENSE)
