# Genesis Forge

A 3D god-game sandbox in the browser. Forge your own solar system, shape each world's elements, engineer species gene by gene, and watch them evolve, build civilisations, fight wars, and spread across the stars under ideologies you design.

Built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/). There is no backend, and your system saves automatically to the browser's local storage.

---

## Quick start

```bash
npm install
npm run dev        # opens http://localhost:5173
```

| Command           | What it does                                   |
| ----------------- | ---------------------------------------------- |
| `npm run dev`     | Start the dev server with hot reload           |
| `npm run build`   | Production build into `dist/`                  |
| `npm run preview` | Serve the production build locally             |

Requires Node 18 or newer.

---

## What you can do

### 🪐 Build the system
- Choose the **star**: Red Dwarf, Yellow Dwarf, White Star or Blue Giant. Brighter stars warm every world.
- **Add up to 10 worlds**: Terran, Ocean, Desert, Volcanic, Ice, Crystal, Gas giant or Barren. You set each one's orbit, size and rings.
- Use **cosmic powers**: comets, asteroid strikes, solar flares and ice ages.

### ⚗️ Shape each world
Every planet has nine elements you can add or remove:

| Element | Effect |
| --- | --- |
| Water | Oceans; needed by carbon life and aquatic species |
| Carbon | Thickens and warms the atmosphere |
| Iron, Silicon | Rocky crust; food for lithovores; fuel for industry |
| Ice | Cools the planet; supports cryogenic life |
| Plasma | Heats the planet; supports plasma life |
| Crystal | Boosts intelligence; supports crystalline life |
| Gold | Speeds up technology |
| Uranium | Energy, mutations, and nuclear risk |

The planet's surface (oceans, lava, ice caps, crystal fields, vegetation), atmosphere glow and clouds are generated procedurally from these values and redrawn as they change.

### 🧬 Engineer life
The **Genome Designer** lets you choose:
- **Biochemistry**: carbon, silicon, plasma, crystalline or cryogenic
- **Habitat**: aquatic, terrestrial, aerial or subterranean
- **Diet**: photosynthetic, herbivore, carnivore, lithovore or energivore
- **Traits**: size, intelligence, aggression, fertility, resilience, mutability, and preferred temperature and tolerance

It shows the genome as a coloured A/C/G/T sequence and predicts **viability**, with reasons such as *"Needs more Water"*. Food webs matter: photosynthesisers make the biomass that herbivores eat, and carnivores hunt everything else.

### 🔭 Zoom to the surface
Press **🔭 Surface view** (or `F`) to dive down to a planet. Each creature appears as a 3D body whose shape comes from its genome:

| Body | Who gets it |
| --- | --- |
| Walker | Land animals |
| Swimmer | Aquatic species (they stay in the oceans) |
| Flyer | Aerial species |
| Burrower | Subterranean species |
| Plant | Photosynthesisers |
| Crystal | Crystalline life |
| Plasma wisp | Plasma-born life |

Land animals stay on land and swimmers stay in the sea, based on the actual painted terrain.

### 🏛 Civilisations
Species with intelligence of 30 or more climb through seven ages, and their settlements grow visibly:

| Age | What you see |
| --- | --- |
| 🔥 Tribal | Hut villages |
| 🌾 Agrarian | Villages ringed by farm fields |
| 🏭 Industrial | Factory blocks and smokestacks (which pollute) |
| ⚛️ Atomic | Towers and glowing reactor domes |
| 🛰️ Spacefaring | Skyscrapers, launch pads, orbiting satellites, colony ships |
| 💫 Interstellar | Megacities and an orbital ring around the planet |

Capitals are labelled on the surface. The **Civs** tab shows each civilisation's capital, ideology, population, cities, wars, colonies and history, and a **Visit** button flies you to the capital.

### ⚑ Ideologies
There are six built-in creeds, and you can found your own with four sliders:
- **Expansion**: how eagerly they colonise other worlds
- **Science**: how fast their technology advances
- **Harmony**: growth, peace and less pollution
- **Militarism**: wars and the risk of nuclear catastrophe

---

## Controls

| Input | Action |
| --- | --- |
| Drag / scroll | Orbit / zoom |
| Click | Select a planet or the star |
| Double-click empty space | Back to the system view |
| `F` / `O` | Surface view / orbit view |
| `Space` | Pause / resume |
| `1`–`4` | Speed 1× · 3× · 10× · 30× |
| `Esc` | Close dialog / deselect |

---

## Project structure

```
├── index.html             App shell (top bar, panel, chronicle, modal host)
├── public/favicon.svg
├── src/
│   ├── main.js            Entry: boot, render loop, sim loop, input
│   ├── styles.css
│   ├── core/              Pure game logic, no rendering
│   │   ├── constants.js   Elements, biochemistries, ages, stars, presets, ideologies
│   │   ├── state.js       World state, save/load, chronicle, event bus
│   │   ├── sim.js         Climate, ecology, evolution, tech, war, colonisation
│   │   ├── noise.js       3D value noise / fBm
│   │   └── utils.js       Helpers, seeded RNG, name generators
│   ├── scene/             Three.js
│   │   ├── scene.js       Renderer, camera, controls, star, starfield
│   │   ├── camera.js      Selection, follow-cam, surface zoom
│   │   ├── planet.js      Planet meshes, atmosphere, clouds, rings
│   │   ├── texture.js     Procedural surfaces + height field
│   │   ├── surface.js     Lat/lon ↔ surface placement, terrain lookup
│   │   ├── life.js        Creatures: dots far away, 3D bodies up close
│   │   ├── civ.js         Settlements, city lights, satellites, orbital rings
│   │   └── effects.js     Colony ships, pulses
│   └── ui/
│       ├── panel.js       Side panel (system view + planet tabs)
│       ├── modals.js      Genome designer, new world, ideologies, help
│       └── hud.js         Planet/capital labels, chronicle, surface banner
```

**How the pieces talk.** `core/` never imports from `scene/` or `ui/`. When the simulation does something visual, such as launching a colony ship, it emits an event on the small bus in `state.js`, and the scene layer listens for it.

**Performance.** The simulation runs 10 ticks per second multiplied by the speed setting, and each tick is 10 years. Creatures and buildings use `InstancedMesh`, so a world full of life is drawn in a few draw calls. Detailed meshes are only shown when the camera is near a planet. At most one planet's surface is repainted every 300 ms.

---

## Tips

- Seed **photosynthesisers first**. Herbivores starve without biomass.
- A Harmonist species pollutes less than an Imperium. Industrial ages add carbon, which warms the planet and can cook your own species.
- Uranium and solar flares speed up evolution, and militaristic Atomic civilisations may destroy themselves.
- Interstellar civilisations can settle almost anywhere. Give them somewhere to go.
- **↺ Reset** starts a fresh system. Saves are stored under the `localStorage` key `genesis-forge-v2`.
