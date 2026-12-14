# Changelog

All notable changes to Tokengotchi are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.10.0]

### Added
- Each stage now changes the drawing, not just the size. Sun: stubs and big eyes (Bitmon), short rays (Tokenmon), longer glowing rays (Promptmon), crown and golden aura (MegaTokenmon). CCito: antenna (Bitmon), plain helmet (Tokenmon), helmet lights (Promptmon), crest of light, crown and aura (MegaTokenmon).
- A white flash when the pet evolves.
- While Claude is working the pet only accepts cookies: playing, sleeping, cleaning and petting get a "not now, I'm working".
- A secret fifth stage, OmegaTokenmon, for pets that get real dedication (the README shows only its name and a silhouette). Once MegaTokenmon, the panel says what is missing.
- Grumpy mood: if a Claude task wakes the pet up (instead of the Wake up button), it stays grumpy for 15 minutes, with a frown and a little less happiness. A cookie cheers it up.
- While Claude works, the Play, Sleep and Clean buttons dim, with a tooltip explaining why.
- Petting hint: hovering over the pet says that a click pets it, and a newly hatched pet tells you so.
- README: image with all the stages of both drawings, with the secret one as a silhouette.

### Fixed
- CCito's crown and crest were cut off at the top of the screen as MegaTokenmon.
- CCito's cheeks looked grey on the green body.
- With CCito, code sparks no longer cross the helmet and the sweat drop sits lower.
- Spanish README: a 5-hour session reset gives +40 energy (was listed as +30).
- Status line: an idle Claude Code session no longer overwrites a newer 5 h / weekly percentage saved by another session (fix by a collaborator).

## [0.9.0]

### Added
- Looks: choose between the classic sun and CCito (a teal square with a light-up helmet, based on a collaborator's desktop pet) from the ☰ menu or the `tokengotchi.dibujo` setting. Minis follow the chosen look.
- Optional voice (`tokengotchi.voz`, off by default): reads out everything, or only what matters (a long task finished, tiredness, limits, growing up), with the system voice. Volume in `tokengotchi.vozVolumen`.
- Idle life (`tokengotchi.ocio`, on by default): after 3 minutes with nothing going on it yawns, plays with a ball, whistles, stretches, looks around or does a somersault; it complains (at most every 8 minutes per stat) when fullness, cleanliness, energy or happiness drop to 25 or below.

## [0.8.2]

### Changed
- Rebalanced `tokens` mode: each wear point now takes 0.5 energy (was 1), 1.5 fullness (was 0.66) and 0.4 happiness (was 0.5), so hunger follows the work and energy lasts longer.
- Sleeping recovers 40 energy per hour (was 20); a 5-hour session reset gives +40 (was +30).

### Added
- Resting: in `tokens` mode, while Claude is idle the pet recovers 10 energy per hour even when awake.

### Fixed
- `/usage` parsing tolerates small format changes (extra text before the colon, a missing "used", a weekly line other than "all models").

## [0.8.1]

### Added
- Animated demo GIF at the top of the README (`npm run gif` regenerates it).

## [0.8.0]

### Changed
- **Renamed from Claudegotchi to Tokengotchi**, a general name for a pet that lives on AI tokens (Anthropic's trademark guidelines do not allow "Claude" in product names). Command and setting IDs are now `tokengotchi.*`; the pet starts over after the rename.
- Stages are now Digimon-style: Bitmon → Tokenmon → Promptmon → MegaTokenmon (localized in Japanese and Chinese).
- Wider label column for the stats, so long labels (e.g. Japanese) fit.
- Status line defaults are in English until the extension writes its own texts.
- `/usage` error messages are translated.

### Added
- Marketplace icon, gallery banner, screenshots in the README, repository/bugs/homepage links, English keywords and the `AI` category.
- `scripts/capturas.js` to regenerate the icon and screenshots.

## [0.7.0]

### Added
- Six languages: Spanish, English, Simplified Chinese, Brazilian Portuguese, French and Japanese (`tokengotchi.idioma`, `auto` follows the VS Code language).
- Localized extension manifest: command titles and setting descriptions (`package.nls.*.json`).
- ☰ menu in the panel: language, mode, check limits, open settings, start over, and the version.
- View title buttons (give cookie, check `/usage`, change language, settings) and a `···` menu (play, sleep, clean, start over).
- Language quick pick (*Change language* command).
- *Open settings* command.
- `scripts/validar-i18n.js` to check translations against Spanish.

### Changed
- Minis are labeled with the agent's short description (or its type when there is none).

## [0.6.0]

### Added
- Live Claude Code activity: the pet pulls out a laptop and types while Claude works, with a tool chip showing the current action and code sparks.
- A "mini" pet for every subagent; it hops on each tool use and merges back into the pet when the agent finishes (background agents included).
- Reactions to a new prompt (wakes up if asleep), to errors and to the end of a turn, with a summary of tools, minis and tokens.
- Spinning status bar icon while Claude is working, plus the number of active minis.

## [0.5.0]

### Changed
- In `tokens` mode, energy depends only on tokens: playing and the passage of time no longer drain it.

### Added
- Extension version shown in the panel.

## [0.4.0]

### Added
- *Check limits (/usage)* button and command, running `claude -p /usage` (uses no tokens).
- Automatic `/usage` query every 15 minutes while the window is focused (`tokengotchi.consultarUsageCadaMin`).
- `tokengotchi.rutaClaude` to set the Claude Code executable.

### Changed
- `/usage` runs with `--no-session-persistence`, so queries leave no session files.

## [0.3.0]

### Added
- 5-hour session and weekly limits, read from an optional Claude Code statusLine script (`statusline.js`) and from the cached copy in `~/.claude.json`.
- Stressed, panic and out-of-juice moods based on the limits.
- Notifications at 80 % of the session or weekly limit.
- Recovery when the 5-hour session resets.

## [0.2.0]

### Added
- Claude Code token usage, read from local transcripts, tires the pet.
- `tokengotchi.modo` (`tokens` / `tiempo`) and `tokengotchi.tokensPorPunto`.
- `tokengotchi.carpetaClaude` for a custom Claude Code data folder.

## [0.1.0]

### Added
- Orange spark pet in the VS Code sidebar: cookies, play, sleep and clean.
- Four growth stages by cookies eaten.
- Status bar item.
- Notifications when hungry, sleepy or covered in crumbs.
- Reward on file save.
- *Start over* command.

[0.7.0]: #070
[0.6.0]: #060
[0.5.0]: #050
[0.4.0]: #040
[0.3.0]: #030
[0.2.0]: #020
[0.1.0]: #010
