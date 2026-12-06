# Breachline

A three-minute graybox defense trial. Hold the floodgate until the evac lift departs. Watch the swarm cross the outer shelf, compress at the gap, and refill the space left by a barrage.

Run `bun run dev` from the Playground root and choose Breachline from the launcher, or open `/games/breachline/` directly. The view requires WebGL 2. Some browsers only expose controllers on localhost or HTTPS.

| Action | Mouse and keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Fly | WASD / arrows, or right-click a waypoint | Left stick | Left pad |
| Aim a stationary bomb run | Mouse | Last flight direction | Tap the field |
| Focus the side cannons on the nearest enemy | Hold left click | Hold right stick in any direction, click and hold it, or hold right trigger | Hold FIRE |
| Rockets | Q or Rockets button | Right bumper | Rockets button |
| Bomb run | Space, or click the button and then the field | Left bumper | Bomb run button |
| Deploy / resume | Enter or menu button | A | Menu button |
| Pause | Esc or pause button | Start | Pause button |

Both cannon pairs automatically target the breach when enemies are in the gap. When the gap is clear, they target the live enemy closest to the breach. With no enemies left, they cover the gap again. Hold focus to swing the teal side guns toward the live enemy closest to your rig while the amber guns keep covering the breach. Rockets strike the teal guns' selected target at launch, whether they're covering the breach or focusing on an enemy. A quarter turn takes about one second. The four barrels fire in sequence, and each shot leaves within 5° of its barrel's current aim. Shots that don't reach the ground within range miss.

A bombing pass follows the rig's movement or, if stationary, the aim. Steer during the pass to change where the drops land. Cycle gap width and swarm pressure before deployment or pause and redeploy. D-pad left and right cycle the settings, and Y redeploys from pause.

Redeploy uses the same seeded approach at the selected pressure. The shared tuning knobs live in `src/field.ts`. The game uses its own ECSpresso world and a rudimentary Three.js view. It needs no runtime downloads or nested package.
