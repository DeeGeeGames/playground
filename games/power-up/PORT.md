# Power Up source

Ported from https://github.com/david0178418/power-up at commit
`27759b6a53596cab640bba5472dfbc9142a30e60`.

Simulation, rendering, controls, fixtures, and tests retain their original
behavior. The entrypoint uses the workspace lifecycle helper and the page links
back to the experiment launcher. ECSpresso handles keyboard focus loss and
collision queries. Changes to this snapshot do not update the source repository.

Run from the workspace root: `bun run dev`, then open `/games/power-up/`.
Run this game's tests with `bun test games/power-up/tests`.
