**English** | [العربية](README.ar.md)

# PC Building Simulator

A browser game that teaches PC assembly, from an empty case to the first boot. English and Arabic.

**[Play it in your browser](https://bouazizfortas95.github.io/pc-building-simulator/)**

## Screenshots

![A finished ATX build](docs/screenshots/finished-build.jpg)

| | |
| --- | --- |
| ![Installing the memory](docs/screenshots/install-memory.jpg) Installing the memory | ![An explained mistake](docs/screenshots/error-explanation.jpg) Every mistake is explained |
| ![Exploded view](docs/screenshots/exploded-view.jpg) Exploded view | ![Mini-ITX build with liquid cooling](docs/screenshots/mini-itx-liquid-cooling.jpg) Mini-ITX with liquid cooling |
| ![BIOS screen](docs/screenshots/bios.jpg) BIOS | ![First boot](docs/screenshots/first-boot.jpg) First boot |
| ![Troubleshooting mode](docs/screenshots/troubleshooting.jpg) Troubleshooting | ![Examination result](docs/screenshots/examination.jpg) Examination |

![Component Academy](docs/screenshots/academy.jpg)

<img src="docs/screenshots/mobile.jpg" width="280" alt="Phone layout"> <img src="docs/screenshots/ar/mobile.jpg" width="280" alt="Phone layout in Arabic">

## Learning ladder

Six tiers lead from a first look inside a computer to the examination. Each tier adds one new layer.

| Tier | Name | What is new |
| --- | --- | --- |
| 0 | Explore the computer | Find the main parts of a finished computer, fit its fans, switch it on |
| 1 | The basic build | Case, motherboard, processor, memory, main drive, and memory compared with storage |
| 2 | Power and cooling | Thermal paste, cooler, fans, and choosing a power supply that is big enough |
| 3 | Graphics and cables | Main cables, graphics card, tidy cables, reading the boot chain |
| 4 | Guided repair clinic | Three computers with one fault each, with the boot chain as a guide |
| 5 | Challenge and examination | Every part, every rule, full scoring |

- Every tier can be opened directly, so a teacher can start a class at any rung.
- In tiers 0 to 3 alerts only explain. They take no points and there is no timer.
- Steps that belong to another tier are done by the game and listed in the mission panel.
- "Full catalogue" opens every part at any time.

The original modes (ten missions, free assembly, challenge, troubleshooting, examination) are still in the menu.

## Run

    npm install
    npm run dev        # development server
    npm run build      # production files in dist/
    npm run preview    # serve the production build
    npm test           # rules, boot, scenario and translation tests

The production build must be opened through a web server, not as a local file.

## Structure

| Folder | Purpose |
| --- | --- |
| `src/data` | Component database: specs, sockets, dimensions, connectors, kits |
| `src/engine` | Pure game logic. `rules.ts` (installing), `validate.ts` (inspection), `boot.ts` (POST), `steps.ts` (missions and tier paths), `modes.ts` (orders, faults and tier rules), `score.ts`, `layout.ts` (positions) |
| `src/scene` | 3D models, camera, cables, dragging |
| `src/ui` | Menus, inventory, mission panel, boot screens, academy. `Tiers.tsx` holds the learning ladder and its introduction cards |
| `src/i18n` | All text, `en.ts` and `ar.ts` |
| `src/store` | `game.ts` (game state, saved in the browser), `save.ts` (reads older saves with safe defaults) |
| `src/audio` | Synthesised sounds and music |

`apply(build, action)` never changes its input. The colour preview, real installs, demonstrations and tests all use it.

## Adding a component

Add an entry to `src/data/parts.ts`. Compatibility follows from its specs (socket, memory type, length, connectors).

## License

[MIT](LICENSE)
