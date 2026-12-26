# Contributing to Railway Rush 3D

Thanks for your interest in contributing to **Railway Rush 3D**! Contributions of all kinds—bug fixes, graphics improvements, new train models, railway biomes, audio effects, multiplayer backend work, and documentation—are warmly welcome.

## Getting Started

1. **Fork** the repository on GitHub.
2. **Clone** your fork locally:
   ```bash
   git clone https://github.com/<your-username>/newgame.git
   cd newgame
   ```
3. **Install dependencies:**
   ```bash
   npm --prefix client install
   ```
4. **Create a feature branch:**
   ```bash
   git checkout -b feat/your-feature-name
   ```
5. **Run the development server:**
   ```bash
   npm run dev
   ```

## Before Opening a Pull Request

Make sure all checks pass cleanly:

```bash
npm run typecheck
npm test
npm run build
```

### Guidelines
- Keep 3D rendering, physics, and simulation logic decoupled inside `client/src/engine/` rather than putting frame loops in React components.
- Preserve existing working modes, controls, and railway simulation rules (junction-only switching, block occupancy signals, stationary boarding validation).
- Add or update Vitest unit tests under `client/src/engine/__tests__/` when changing physics, signals, traffic, passenger, or career logic.
- Test visual changes in Google Chrome to confirm smooth frame rates and no console/WebGL errors.
- Keep commits concise and descriptive (e.g., `feat:`, `fix:`, `docs:`, `perf:`).

## Submitting Changes

1. Push your branch to your fork:
   ```bash
   git push origin feat/your-feature-name
   ```
2. Open a **Pull Request** against `main` describing:
   - What changed and why
   - Screenshots or brief notes if you modified 3D visuals or UI
   - Confirmation that `typecheck`, `test`, and `build` passed

## Reporting Issues & Feature Ideas

Open a GitHub Issue with:
- Clear steps to reproduce (for bugs)
- Browser/OS details and any console errors
- Expected vs. actual behavior

By contributing to this repository, you agree that your contributions will be licensed under the [MIT License](LICENSE).
