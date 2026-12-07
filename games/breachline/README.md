# Breachline

A three-minute graybox defense trial across a 288 × 252 m battlefield. Patrol the floodgate until the evac lift departs. The camera follows the rig, and the overview map shows the entire wall, swarm, lift, and current view.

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

The wall starts completely intact. Attackers damage the sections they touch; cracks and amber panels show weakening areas. The horde redirects toward these weaknesses. A destroyed section first opens a 2.35 m hole, admitting roughly one unit abreast. Physical collisions and crowd braking keep the remaining units queued outside. Attacks against the edges widen the hole and damage neighboring sections, eventually joining openings. Clearing a queue stops its attacks; the wall does not repair itself. Player weapons damage the horde, while wall damage comes from enemy contact.

Both cannon pairs automatically cover the breach nearest the rig when enemies occupy it. When it is clear, they track the live enemy closest to it. Before the first breach, they track enemies near the weakest section (or the center of an intact wall). With no enemies left, they cover that section again. Hold focus to swing the teal side guns toward the live enemy closest to your rig. Rockets strike the teal guns' selected target at launch. A quarter turn takes about one second. The four barrels fire in sequence, and each shot leaves within 5° of its barrel's current aim. Shots that don't reach the ground within range miss.

A bombing pass follows the rig's movement or, if stationary, the aim. Steer during the pass to change where the drops land. Cycle wall strength and swarm pressure before deployment or pause and redeploy. D-pad left and right cycle the settings, and Y redeploys from pause. Each redeployment restores the entire wall. Enemies that get through converge on the lift and damage it on arrival.

Redeploy uses the same seeded approach at the selected pressure. The shared tuning knobs live in `src/field.ts`. The game uses its own ECSpresso world and a rudimentary Three.js view. It needs no runtime downloads or nested package.
