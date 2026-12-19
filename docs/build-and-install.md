# Building and installing from source

## Build

```sh
npm install
npm run build
```

Bundles `src/` into `dst/main.js` (CommonJS, `obsidian` external, minified) and copies
`manifest.json` into `dst/`. `npm run dev` rebuilds on change during development.

All common tasks are also available as `just` recipes:

| Command | What it does |
|---|---|
| `just install` | Install dependencies, including devDependencies even with `NODE_ENV=production` |
| `just build` | Bundle `src/` into `dst/main.js` and copy `manifest.json` into `dst/` |
| `just dev` | Rebuild `dst/main.js` on change during development |
| `just test` | Run the `node:test` suite against `src/`, no build needed |
| `just check` | Syntax-check all `src/` modules |

## Install from source into any vault

1. Build the bundle; the build also copies `manifest.json` into `dst/`:

   ```sh
   npm install
   npm run build
   ```

   Output: `dst/main.js` (minified bundle) and `dst/manifest.json` (copied from the repo root).

2. Copy both files into the vault's plugins folder — the folder name must match the id in
   `manifest.json`:

   ```sh
   mkdir -p "<vault>/.obsidian/plugins/yandex-calendar-integration-remastered"
   cp dst/* "<vault>/.obsidian/plugins/yandex-calendar-integration-remastered/"
   ```

3. Restart Obsidian and enable **Yandex Calendar Integration Remastered** in Settings →
   Community plugins.
