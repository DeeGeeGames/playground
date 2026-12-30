# Browser experiments

- This is a browser-only workspace for disposable prototypes. Keep games easy
  to extract into their own repositories; do not add desktop or Steam setup.
- Each game lives under `games/<slug>/` with an `index.html` and owns its world,
  rules, styles, assets, and tests. Add launcher links in `src/catalog.ts`.
- Build tooling discovers game pages. Adding a game must not require changing
  package scripts, build entry lists, server routes, or CI.
- Keep reusable helpers in `shared/` and import them explicitly. Do not create
  a shared singleton ECS world or force physics/rendering choices on all games.
- Consult the ECSpresso skill before choosing a new game's architecture.
  Prefer the parts that save meaningful implementation or maintenance work.
  A small game can use plain TypeScript. Choose the simulation and renderer
  per game and keep existing game-specific requirements.
- Rig Assault keeps decisions and movement in roster order in one fixed-step
  resource and calls standalone A* for routes. Dreadwake gives optional
  passage traffic its own entity lifetime alongside the battle resource.
  Power Up uses interacting input, physics, collision and combat plugins.
  Mix these approaches as needed. Avoid proxy entities that only copy state.
- When substantial custom infrastructure duplicates a framework capability
  or exposes a reusable gap, describe the gap and a useful improvement in
  the PR. Routine architecture choices need no report or upstream ticket.
- Support mobile touch, keyboard and mouse, and game controllers in both menus
  and gameplay. Keep layouts usable on small screens.
- Use strict TypeScript without `any`, non-null assertions, or unchecked casts.
  Prefer function expressions and tabs. Preserve unrelated edits.
- Run `bun run check` for delivery and validate browser-visible behavior in a
  production preview. Report simulated input separately from hardware checks.
- Use relative asset and navigation URLs. Namespace persisted data per game.
- Release task-created processes and browser tabs; preserve user-owned tabs.
- Deliver changes by PR. Never bypass branch protection or merge a head whose
  required checks have not succeeded. Keep publishing on protected `master`.
