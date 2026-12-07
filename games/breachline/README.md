# Breachline

A three-minute graybox defense trial across a 288 × 252 m battlefield. Patrol the floodgate until the evac lift departs. The camera follows the rig, and the overview map shows the entire wall, swarm, lift, and current view.

Run `bun run dev` from the Playground root and choose Breachline from the launcher, or open `/games/breachline/` directly. The view requires WebGL 2. Some browsers only expose controllers on localhost or HTTPS.

| Action | Mouse and keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Fly | WASD / arrows, or right-click a waypoint | Left stick | Left pad |
| Focus all cannons on a point | Left-click inside the range ring | Aim with right stick, select with right trigger or stick click | Tap inside the range ring |
| Return to automatic fire | Click the same point again | Release right stick and press right trigger or stick click | Tap the same point again, or tap AUTO |
| Install or fire rockets | Q or Rockets button | Right bumper | Rockets button |
| Install or start bomb run | Space or Bomb run button | Left bumper | Bomb run button |
| Deploy / resume | Enter or menu button | A | Menu button |
| Pause | Esc or pause button | Start | Pause button |

Each burrow gives a six-second seismic warning. Amber rings mark the site on the field and overview map, and the countdown names the sector even if it is offscreen. Once open, the burrow releases a steady stream of attackers outside the floodgate, then seals. Collapse it early with focused cannon fire, a rocket salvo, or a bombing pass. A collapse stops that site's reinforcements for the rest of the run and leaves rubble marked with an X on the overview, but enemies already out keep attacking. A focus point on the collapsed mouth clears automatically. Later openings overlap.

The wall starts completely intact. Attackers damage the sections they touch; cracks and amber panels show weakening areas. The horde redirects toward these weaknesses. A destroyed section first opens a 2.35 m hole, admitting roughly one unit abreast. Physical collisions and crowd braking keep the remaining units queued outside. Attacks against the edges widen the hole and damage neighboring sections, eventually joining openings. Clearing a queue stops its attacks; the wall does not repair itself. Player weapons damage the horde, while wall damage comes from enemy contact.

All four cannons share a 42 m targeting radius around the rig. They engage the in-range enemy closest to either the wall or the evac lift, and hold fire when there is no target. Focus locks all four cannons to a ground point. Selecting the same point again returns to auto. Selecting a different in-range point moves the lock. If you fly out of range, automatic fire resumes until the point is back in range. Rockets use the same target when launched. A quarter turn takes about one second. The four barrels fire in sequence, and each shot leaves within 5° of its barrel's current aim. Shots that don't reach the ground within range miss.

The rig starts with cannons only. Destroyed enemies have an 18% chance to drop a gold salvage cache, with a guaranteed drop after seven misses. Leaks do not drop salvage. Fly within 6.5 m of a cache to recover it before it expires after 24 seconds. Either secondary weapon costs 5 salvage to install first. The other costs 15 more. Use the weapon's normal control when it says INSTALL, then press again when you want to fire. No salvage or installed weapons carry over on redeploy. The burrow schedule is unchanged. In automatic mode the cannons can intercept enemies without damaging the mouth, so leaving one open to earn salvage is deliberate.

The rig turns toward the active weapon target, whether selected automatically or by focus fire. Without a target it keeps its heading, or faces along an active bombing pass. A bombing pass starts in the direction of movement or, if stationary, in the direction the rig is facing. Steer during the pass to change where the drops land. Cycle wall strength and swarm pressure before deployment or pause and redeploy. D-pad left and right cycle the settings, and Y redeploys from pause. Each redeployment restores the entire wall. Enemies that get through converge on the lift and damage it on arrival.

Redeploy uses the same timed burrow sequence and seeded enemy patterns at the selected pressure. The shared tuning knobs live in `src/field.ts`. The game uses its own ECSpresso world and a rudimentary Three.js view. It needs no runtime downloads or nested package.
