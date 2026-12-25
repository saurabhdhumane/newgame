# Railway Rush 3D

A high-speed 3D railway racing game built with **React**, **TypeScript**, **Three.js (WebGL)**, and **Web Audio API**.

## Phase 1 Status: Playable Single-Player Prototype

### Implemented Features
- **Mountain Express 3D Corridor (3.4 km, 4 parallel tracks)**
  - Smooth spline-based sweeping curves and vertical grades
  - Continuous crushed-ballast embankment, dual steel rails per lane, instanced sleepers, and overhead catenary gantries with contact wires
  - 2 concrete-lined railway tunnels (`Ironspine Tunnel`, `Summit Bore Tunnel`) with warm interior lighting
  - 2 steel truss viaduct bridges (`Eagle Gorge Viaduct`, `Alpine River Crossing`) over alpine rivers
  - Maintenance & speed-restricted hazard zones with animated amber warning beacons
  - Golden-hour PBR lighting, procedural sky dome, snow-capped alpine peaks, instanced conifer forests, and drifting clouds
- **Detailed Articulated PBR Trains**
  - 3-car consist (aerodynamic bullet locomotive + 2 articulated coaches with gangway bellows) following the spline independently through curves
  - 4 playable liveries & stat profiles: **Hayabusa V9**, **Apex Eurostar**, **Obsidian Rail GT**, and **Glacier Express**
  - Rotating bogie wheelsets, glowing headlights (dynamic spotlight inside tunnels), brake lights, pantograph, and turbo boost exhaust plumes
- **Physics, AI & Game Loop**
  - Fixed-timestep (`60 Hz`) physics outside React render cycle
  - Longitudinal power curve, braking, slope grade physics, aerodynamic slipstream drafting, rechargeable turbo boost, and smooth S-curve lane switching with body roll
  - Intelligent AI rivals across **Easy, Medium, Hard, and Expert** difficulties (hazard avoidance, overtaking, boost management)
  - Single-player race, Practice run, and Time Trial modes
- **5 Camera Modes (`C`)**
  - Chase, Driver Cabin, Nose Cam, Side Track, and Cinematic broadcast angles
- **Procedural Web Audio Engine**
  - Velocity-scaled traction motor hum, rhythmic rail-joint clacks, pneumatic brake hiss, track switch clunk, turbo boost surge, dual-tone express horn (`H`), countdown tones, and finish fanfare
  - Separate volume sliders for Master, Engine & Rails, Effects & Horn, and Ambient Score
- **Modern Motorsport UI**
  - Live 3D orbiting backdrop on the main menu
  - Racing HUD with digital speedometer, boost bar, live standings, track progress bar, SVG minimap, hazard warnings, FPS indicator, and mobile touch controls
  - Pause menu, settings modal, and podium-style results screen

## Controls
| Action | Desktop | Mobile |
| --- | --- | --- |
| Accelerate | `W` / `Up Arrow` | `GAS` button |
| Brake | `S` / `Down Arrow` | `BRAKE` button |
| Switch Left / Right Track | `A` / `D` or `Left` / `Right` | `LEFT` / `RIGHT` buttons |
| Turbo Boost | `Space` | `BOOST` button |
| Cycle Camera | `C` | Camera button |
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
