# Railway Rush 3D

[![Play Live](https://img.shields.io/badge/Play%20Live-railway--rush--3d.vercel.app-f4a22c?style=flat&logo=vercel)](https://railway-rush-3d.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Built with Three.js](https://img.shields.io/badge/Three.js-WebGL-000000?logo=three.js)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-React-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

A high-speed 3D railway racing game and open-world train simulator built with **React**, **TypeScript**, **Three.js (WebGL)**, and **Web Audio API**.

**Play live in Chrome:** [https://railway-rush-3d.vercel.app](https://railway-rush-3d.vercel.app)

## Open World Railway Simulator & Career Mode

### Implemented
- **Persistent AI Railway Traffic & Timetable (`TrafficManager.ts`, `TrafficBoardModal.tsx`)**
  - **6 bidirectional AI train categories:** `Alpine Local`, `Mountain Express`, `Summit Superfast`, `Valley Overnight`, `Timber Freight`, and `Rail Inspection Unit`
  - Centralized simulation clock (`HH:MM:SS`), **platform reservation manager**, safe headway separation, and a full **10-step station arrival/departure state machine** (approach → brake → stop → doors open → dwell → doors close → depart)
- **Passenger Journey Mode & Ticket Booking (`PassengerSystem.ts`, `TicketBookingModal.tsx`, `PassengerHud.tsx`)**
  - Book real tickets across stations with live train selection, **coach classes (`A1 Executive`, `B1 AC Sleeper`, `C1 Second Class`)**, **seat availability grid**, fare calculation, credits deduction, and PNR issuance
  - **Strict boarding validation:** blocks boarding moving trains or closed doors; board (`E`) only when stopped with doors open
  - **Controllable human character:** `WASD` walk, `Shift` run, `Space` jump, `V` 1st/3rd person camera, collision-aware platform & coach movement, and **crowd AI** state machine synced to train arrivals
- **Walkable 3D Coach Interiors (`InteriorBuilder.ts`)**
  - Dedicated 2-coach interior (`Executive Chair Car` + `AC Sleeper Berth Car`) with cushioned seats, reserved seat highlight, upper/lower berths, luggage racks, oscillating ceiling fans, warm LED lights, lavatory module, route display board, and emergency extinguisher
- **Persistent Railway Career Mode (`CareerService.ts`, `CareerDashboardModal.tsx`)**
  - **5 Ranks (`Trainee Driver` → `Senior Locomotive Driver`)**, **8 live gameplay-tracked missions**, XP & virtual credits, safety score, unlocked trains, achievements, and driving stats persisted via `localStorage`
- **GLSL Animated Water Rendering (`WaterSystem.ts`)**
  - Custom vertex/fragment water shader with multi-octave flowing waves, Fresnel sky/environment reflections, sun/moon specular shimmer, shallow-to-deep turquoise transparency, and shoreline foam
  - **Eagle Gorge River**, **Mirror Alpine Lake**, **Twin Cascading Waterfall** with rising mist particles, **Highland Reservoir**, and **Azure Coastal Ocean Bay**
- **6 Diverse Geographical Biomes (`BiomeSystem.ts`, `WorldChunks.ts`)**
  - Smooth cross-faded transitions across **Alpine Countryside → Evergreen Forest & Lake → Golden Valley Plains → Red Mesa Desert → Highland Metropolis (City) → Azure Finish Coast**
  - Agricultural crop fields, **Modern City glass skyscrapers** with glowing night window bands, streetlights, desert/coastal palm groves, timber-framed alpine villages, and perimeter railway fencing
- **Living Wildlife & Moving Road Traffic (`WildlifeAndTraffic.ts`)**
  - Grazing **forest deer**, pasture **cows**, fluttering **butterflies**, and soaring **bird flocks** safely outside the rails
  - Moving **cars, buses, trucks, motorcycles, and flashing emergency vehicles** obeying active railway crossing barriers and stop lines
- **Continuous Day-Night Cycle & Celestial Sky (`WeatherSystem.ts`)**
  - **Sunrise/Morning, Afternoon, Sunset, and Night** with moving sun, glowing **Moon**, **1,000 sparkling stars**, plus auto-cycle in Long Journey & Free Drive
- **New Playable Modes:** **Long Journey**, **Free Drive**, **Survival**, **Storm Run (Weather Challenge)**, **Practice**, **Time Trial**, and **Single Player Race**
- **Long-Distance Chunked Railway World (`6.0 km` Mountain Express Corridor)**
  - Track count transitions naturally: **4 → 2 → 3 → 2 → 4 → 2 → 4 → 2 → 4 tracks** with tapered ballast beds and continuous connected rails/sleepers
  - **Chunk-based streaming (`500m` chunks)** keeping nearby scenery active and culling far chunks automatically for smooth Chrome frame rates
  - **8 physical railway junctions (`J1–J8`)** with S-curve turnout rails, animated orange switch blades, overhead chevron indicators, and route interlocking
- **Multi-Species Wind-Animated Vegetation & Alpine World**
  - Textured 3-tier **Alpine Spruce/Pine**, branching **Broadleaf Forest Oaks**, slender **Woodland Cypresses**, bushes/shrubs, grass & wildflower tufts, and stratified granite boulders
  - Perimeter wooden fencing, electric utility poles, trackside speed-limit boards, junction signal towers, **alpine village chalets** with terracotta roofs, and soaring birds
- **Dynamic Weather & Time-of-Day System**
  - **Morning, Afternoon, Sunset, and Night** lighting with procedural sky gradients and **PMREM** metallic reflections
  - **Clear, Cloudy, Rain, Heavy Rain, Fog, Storm, and Snow** with falling precipitation particles, thunder lightning flashes, **wet reflective rails/ballast**, and real **adhesion grip physics** affecting stopping distances
- **Detailed Articulated PBR Trains & Crash/Derailment System**
  - 3-car articulated consists with passenger sliding doors, grab handrails, underbody air compressor tanks, automatic couplers, rotating bogie wheelsets, headlights (`L`), brake lights, and pantograph
  - Train **mass & momentum (`355–465t`)**, **Emergency Brake (`E`/`B`)**, structural integrity (`HP`), and **3-tier crash mechanics (Minor / Major / Critical)** with carriage jackknifing, smoke/sparks, cinematic crash camera, and **GAME OVER** screen
- **4-Aspect Block Signals, 3 Stations & 3 Active Road Crossings**
  - Real occupancy-driven `GREEN / DOUBLE_YELLOW / YELLOW / RED` signals, stopping-distance alerts, cab AWS chimes, and **SPAD** penalties
  - **Summit Village**, **Cascade Valley**, and **Highland Pass** stations with platforms, canopies, buildings, clocks, benches, waiting passengers, and **+100% Boost** stop bonuses
  - 3 active road crossings with ETA-triggered flashing lights, bells, animated inward-swinging barriers, and stopped road traffic
- **3D First-Person Driver Cabin & 6-Mode Smart Camera (`C`)**
  - Live canvas speedometer/limit/brake-pipe pressure gauge, animated throttle lever, illuminated cab-signal lamps, headlight indicator, A-pillars, and dual wipers
  - **Close Chase**, **Wide Cinematic**, **Driver Cabin**, **Nose Cam**, **Side Track**, **Elevated Overview**, plus **Cinematic Crash Camera**
- **Spatial Procedural Web Audio Engine**
  - Motor hum, rail-joint clacks, tunnel acoustics, cabin soundproofing, air brakes, emergency brake air dump, switch clunk/buzz, AWS signal chime, crossing bells, station chimes, thunder rumbles, and catastrophic metal/glass crash synthesis

## Controls
| Action | Desktop | Mobile |
| --- | --- | --- |
| Accelerate | `W` / `Up Arrow` | `GAS` button |
| Brake | `S` / `Down Arrow` | `BRAKE` button |
| Emergency Brake | `E` / `B` | — |
| Switch Route @ Junction | `A` / `D` or `Left` / `Right` | `SW L` / `SW R` buttons |
| Turbo Boost | `Space` | `BOOST` button |
| Cycle Camera (6 Modes) | `C` | Camera button |
| Toggle Headlights | `L` | Lamp button |
| Express Horn | `H` | `HORN` button |
| Pause / Settings | `ESC` | Pause button |

### Passenger Journey Controls
| Action | Key |
| --- | --- |
| Walk / Turn | `W` `A` `S` `D` or Arrow Keys |
| Run | `Shift` |
| Jump | `Space` |
| Toggle 1st / 3rd Person | `V` |
| Board / Sit / Stand / Exit | `E` |

## Local Development

```bash
npm --prefix client install
npm run dev
```

### Tests & Build
```bash
npm run typecheck
npm test
npm run build
```

## Contributing

Contributions are **open and welcome**! Whether you want to fix bugs, enhance 3D train models/biomes, improve physics/audio, or help build the Node.js + Socket.IO multiplayer backend, please read [CONTRIBUTING.md](CONTRIBUTING.md) and open a Pull Request or Issue.

## Roadmap
- **Phase 2:** Additional environments (dedicated Modern City, Desert Run, Tropical Express, Snow Adventure routes), power-ups (Turbo, Shield, Recharge, Repair, Slowdown), expanded Train Garage customization
- **Phase 3:** Node.js + Express + Socket.IO real-time multiplayer server (2–8 player private rooms, room codes, ready-up lobby, server-authoritative race/signal/switch/traffic/crash sync), MongoDB persistence via `MONGODB_URI` with local JSON/in-memory fallback, global leaderboards, user profiles & progression
- **Phase 4–5:** Audio & visual polish, cross-browser QA, and deployment

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
