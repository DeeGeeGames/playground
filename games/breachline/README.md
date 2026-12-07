# Breachline

A three-minute graybox defense trial across a 288 × 252 m battlefield. Patrol the floodgate until the evac lift departs. The camera follows the rig, and the overview map shows the entire wall, swarm, lift, and current view.

Run `bun run dev` from the Playground root and choose Breachline from the launcher, or open `/games/breachline/` directly. The view requires WebGL 2. Some browsers only expose controllers on localhost or HTTPS.

| Action | Mouse and keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Fly | WASD / arrows, or right-click a waypoint | Left stick | Left pad |
| Face | Point the mouse over the field | Left stick, in the direction of flight | Right pad |
| Focus weapons on a point | Left-click inside the range ring | Aim with right stick, select with right trigger or stick click | Tap inside the range ring |
| Return to automatic fire | Click the same point again | Release right stick and press right trigger or stick click | Tap the same point again, or tap AUTO |
| Pick a power-up | Click a card or press 1–3 | D-pad left/right, then A | Tap a card |
| Deploy / resume | Enter or menu button | A | Menu button |
| Pause | Esc or pause button | Start | Pause button |

Each burrow gives a six-second seismic warning. Amber rings mark the site on the field and overview map, and the countdown names the sector even if it is offscreen. Once open, the burrow releases a steady stream of attackers outside the floodgate, then seals. Collapse it early with focus fire or by dropping bombs over the mouth. A collapse stops that site's reinforcements for the rest of the run and leaves rubble marked with an X on the overview, but enemies already out keep attacking. A focus point on the collapsed mouth clears automatically. Later openings overlap.

The wall starts completely intact. Attackers damage the sections they touch; cracks and amber panels show weakening areas. The horde redirects toward these weaknesses. A destroyed section first opens a 2.35 m hole, admitting roughly one unit abreast. Physical collisions and crowd braking keep the remaining units queued outside. Attacks against the edges widen the hole and damage neighboring sections, eventually joining openings. Clearing a queue stops its attacks; the wall does not repair itself. Player weapons damage the horde, while wall damage comes from enemy contact.

The rig deploys with one center-mounted machine gun that can target in any direction. Each side-mounted gun, rocket launcher, and laser picks its own target from a 210° arc centered outward from its mount. All aimed weapons prioritize eligible enemies that have crossed the wall, picking the one closest to the evac lift. Otherwise they pick the eligible enemy closest to any open breach, or closest to the wall itself before the first breach. Targeting starts at 21 m around the rig. Each Weapon range power-up adds 5 m to automatic targeting and manual focus range for these weapons. Focus locks weapons that can reach the selected ground point. The others keep targeting automatically. Selecting the same point again returns every weapon to auto. Automatic aimed fire can intercept attackers near a burrow without damaging its mouth. Bombs damage an open burrow if the blast overlaps it, even without focus.

Destroyed enemies have an 18% chance to drop a gold salvage cache, with a guaranteed drop after seven misses. Enemies that reach the lift do not drop salvage. Fly within 6.5 m to collect a cache before it expires after 24 seconds. Collect 3 salvage to pause and choose one of three random power-ups. Salvage pickup radius is a repeatable choice that adds 2 m to collection range each time. Each later draft costs one more salvage. Extra salvage carries toward the next choice, but none of the run's upgrades or salvage carries over on redeploy.

Additional mounts alternate sides and extend outward without a slot cap. Power-ups for a weapon family start appearing once you have that weapon. They apply to current and future mounts in the family.

| Weapon | Stock behavior | Repeatable power-ups |
| --- | --- | --- |
| Machine gun | Sweeps to the next aim point and fires with up to 5° of spread. Larger enemies can take more than one hit. | Fire rate and damage, including the starter gun |
| Rocket launcher | Automatically launches one rocket every 4.5 seconds while a target is available. Extra rockets in a volley launch 0.15 seconds apart. | Launch rate, blast radius, and rockets per volley |
| Laser emitter | Sweeps between targets. Its narrow beam damages enemies around the impact point, not enemies along the beam. The impact leaves a burning trail that does no extra damage. Spots fade after 2.5 seconds, plus 35% of that base time per Laser damage upgrade. | Impact radius and damage per second |
| Bomb rack | Automatically drops one bomb straight below the rack every 4.5 seconds, even without a target. Extra bombs drop 0.15 seconds apart. | Drop rate, blast radius, and bombs per volley |

Weapons don't steer the hull. Turn the rig to bring targets into a side mount's firing arc. The rig keeps its last heading when the facing stick is centered or the mouse leaves the field. Fly over targets to line up bomb drops. Cycle wall strength and swarm pressure before deployment or pause and redeploy. D-pad left and right cycle the settings, and Y redeploys from pause. Each redeployment restores the entire wall. Enemies that get through converge on the lift and damage it on arrival.

Redeploy uses the same timed burrow sequence and seeded enemy patterns at the selected pressure, with fresh upgrade draws. The shared combat tuning lives in `src/field.ts` and power-up scaling in `src/salvage.ts`. The game uses its own ECSpresso world and a rudimentary Three.js view. It needs no runtime downloads or nested package.
