# Railway Rush 3D

A high-speed 3D railway racing game built with **React**, **TypeScript**, **Three.js (WebGL)**, and **Web Audio API**.

## Realistic Train Simulation Features

### Implemented
- **Dynamic Railway Network (`4.2 km` Mountain Express Corridor)**
  - Track count transitions naturally: **4 → 2 → 3 → 2 → 4 → 2 → 4 tracks** with tapered ballast beds and continuous connected rails/sleepers
  - **6 physical railway junctions (`J1–J6`)** with S-curve turnout rails, animated orange switch blades, overhead chevron indicators, and route interlocking (switching is only allowed when approaching a junction with a valid alternate route!)
- **4-Aspect Block Occupancy Signalling (`GREEN / DOUBLE_YELLOW / YELLOW / RED`)**
  - Real per-block occupancy tracking across all active lanes
  - Physical colour-light signal masts, HUD signal head, live stopping-distance calculation, braking warnings, cab AWS chimes, and **SPAD (Signal Passed At Danger)** penalties
- **Passenger Stations & Optional Stop Challenges**
  - **Summit Village** and **Cascade Valley** stations with concrete platforms, canopy roofs, benches, station buildings, clocks, digital name boards, and waiting passengers
  - Approach speed restrictions, arrival chimes, and a **+100% Boost Stop Bonus** for halting smoothly at a platform
- **Active Road Railway Crossings**
  - **Ironspine Rd Crossing** and **Valley Highway Crossing** with ETA-triggered flashing red lights, warning bells, animated crossing barriers swinging down before arrival and reopening after clearance, and stopped traffic (cars, buses, trucks)
- **3D First-Person Driver Cabin (`C`)**
  - Contoured desk console, live canvas speedometer/limit/brake-pipe pressure gauge, animated throttle lever, illuminated cab-signal lamps, headlight indicator (`L`), A-pillars, and dual moving windshield wipers
- **6 Intelligent Distance-Based Camera Modes (`C`)**
  - **Close Chase**, **Wide Cinematic** (auto-zooms on speed/turns/junctions/bridges), **Driver Cabin**, **Nose Cam**, **Side Track**, and **Elevated Overview**
- **Procedural Web Audio Engine**
  - Traction motor hum, rhythmic rail-joint clacks, tunnel acoustics, cabin soundproofing, air brake hiss, switch blade clunk, switch-locked buzz, AWS signal chime, crossing bell, station chime, express horn (`H`), countdown tones, and finish fanfare
- **Articulated PBR Trains & Physics**
  - 4 playable 3-car articulated consists (**Hayabusa V9**, **Apex Eurostar**, **Obsidian Rail GT**, **Glacier Express**) with curve cant/banking, suspension bounce, rotating wheelsets, headlight beam toggle (`L`), slipstream drafting, turbo boost, and intelligent AI routing

## Controls
| Action | Desktop | Mobile |
| --- | --- | --- |
| Accelerate | `W` / `Up Arrow` | `GAS` button |
| Brake | `S` / `Down Arrow` | `BRAKE` button |
| Switch Route @ Junction | `A` / `D` or `Left` / `Right` | `SW L` / `SW R` buttons |
| Turbo Boost | `Space` | `BOOST` button |
| Cycle Camera (6 Modes) | `C` | Camera button |
| Toggle Headlights | `L` | Lamp button |
| Express Horn | `H` | `HORN` button |
| Pause / Settings | `ESC` | Pause button |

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

## Roadmap
- **Phase 2:** Additional environments (Modern City, Desert Run, Tropical Express, Snow Adventure), power-ups (Turbo, Shield, Recharge, Repair, Slowdown), dynamic weather, expanded Train Garage customization
- **Phase 3:** Node.js + Express + Socket.IO real-time multiplayer server (2–8 player private rooms, room codes, ready-up lobby, server-authoritative race sync), MongoDB persistence via `MONGODB_URI` with local JSON/in-memory fallback, global leaderboards, user profiles & progression
- **Phase 4–5:** Audio & visual polish, cross-browser QA, and deployment
