# Cómo publicar Tokengotchi

Checklist para publicar en el **VS Code Marketplace** y en **Open VSX**. Versión actual: la de `version` en `package.json`.

## 1. Antes de empezar

- [ ] `npm test` pasa (pruebas + `scripts/validar-i18n.js`).
- [ ] Subiste `version` en `package.json` y agregaste la entrada en `CHANGELOG.md`.
- [ ] Probaste el `.vsix` instalado en una ventana limpia (`code --install-extension tokengotchi-<versión>.vsix`).

## 2. Campos de `package.json`

Ya están todos los recomendados: `repository`, `bugs`, `homepage` (apuntan a `github.com/ChristianKrobn/tokengotchi`), `icon` (`images/icon.png`, 128×128), `galleryBanner`, `categories` (`Other`, `AI`) y `keywords` en inglés.

- El ícono y las capturas se regeneran con `node scripts/capturas.js` (usa Chrome o Edge sin ventana).
- El comando *Abrir ajustes* toma el ID de la extensión solo (`context.extension.id`), así que sigue andando si cambia el `publisher`.

## 3. Crear el publisher (Marketplace)

1. Entrá a <https://marketplace.visualstudio.com/manage> con una cuenta de Microsoft.
2. Creá el publisher. El **ID tiene que coincidir con `publisher` en `package.json`** (hoy: `krobn`). Si el ID ya está tomado, elegí otro y cambiá `package.json`.

## 4. Token de Azure DevOps (PAT) y login

1. En <https://dev.azure.com> creá una organización (si no tenés) y un **Personal Access Token**:
   - Organization: **All accessible organizations**.
   - Scopes: **Marketplace → Manage**.
2. Guardá el token en un lugar seguro; no lo pongas en el repo.
3. Logueate:

   ```bash
   npx @vscode/vsce login krobn
   ```

## 5. Publicar en el Marketplace

```bash
npx @vscode/vsce package     # opcional: revisar el .vsix antes
npx @vscode/vsce publish
```

- `vsce publish patch|minor|major` sube la versión y publica en un paso.
- Revisá la lista de archivos que muestra `vsce package`: lo que no esté en `.vscodeignore` va dentro del paquete (`docs/`, `test/`, `scripts/` y `web/` ya están excluidos).
- Con `repository` cargado, `vsce` reescribe los links e imágenes relativos del README a URLs del repo de GitHub. Por eso **el repo tiene que estar subido (y público) antes de publicar**: si no, las capturas no cargan en el Marketplace.

## 6. Publicar en Open VSX

1. Creá una cuenta en <https://open-vsx.org> (con GitHub) y firmá el acuerdo de publicador.
2. Generá un access token en tu perfil.
3. Creá el namespace (una sola vez) y publicá:

   ```bash
   npx ovsx create-namespace krobn -p <token>
   npx ovsx publish tokengotchi-<versión>.vsix -p <token>
   ```

## 7. Capturas y GIF

- Ya hay tres capturas en `images/` (trabajando con minis, tranquilo con límites, menú en japonés) y están en los dos README.
- Pendiente opcional: un GIF corto (la mascota comiendo, la laptop mientras Claude trabaja y un mini saliendo y volviendo). Se puede grabar con ScreenToGif o similar y guardarlo en `images/`.
- Antes de capturar, revisá que no se vean rutas de tu máquina, nombres de proyectos ni datos personales.

## 8. Revisar el README

- [ ] Sin rutas locales absolutas (nada tipo `C:\Users\...` ni `/home/...`): usar `~/.claude`, `<carpeta-del-repo>`, etc.
- [ ] Sin mails personales ni otros datos privados.
- [ ] Links relativos que funcionen en el Marketplace (o URLs completas al repo).
- [ ] La línea "Not affiliated with Anthropic" arriba de todo (ya está en `README.md` y `README.es.md`).

## 9. Marcas

- **Claude / Anthropic**: según la documentación legal de Anthropic, no se pueden usar "Claude", "Claude Code" ni "Anthropic" como parte del nombre de un producto ni sugerir que Anthropic lo respalda. Por eso la extensión pasó de *Claudegotchi* a **Tokengotchi**, y las etapas a Bitmon → Tokenmon → Promptmon → MegaTokenmon. Mencionar Claude Code en el texto para explicar la compatibilidad sí está permitido. Guías: <https://www.anthropic.com/legal/trademark-guidelines>.
- [ ] Mantené el aviso "Not affiliated with Anthropic" en los dos README.
- [ ] No uses el logo de Claude ni de Anthropic en el ícono ni en las capturas.
- **Tamagotchi / Digimon** (Bandai): el sufijo "-gotchi" y los nombres "-mon" se usan mucho en proyectos de terceros; los nombres de las etapas no son Digimon reales. Igual, buscá "Tokengotchi" en el Marketplace y en Open VSX antes de publicar, por si ya está tomado.
