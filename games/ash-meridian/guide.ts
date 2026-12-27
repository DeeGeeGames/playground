import { html } from 'lit-html';
import { arsenal } from './career-sim';
import { weapons } from './model';

const pages = [
	['First drop', [
		['A border without a treaty', 'The last carrier left Axle with nine worlds still fighting over the gates. Your company can sell protection to the locals or take another flag through their lines. Try the training drill before your first contract to learn movement and fire without risking a crew.'],
		['1   Move', 'Your white squad deploys on the left. The amber marker shows whose turn it is. Pick a dotted hex, check the facing arrow and confirm the move. Hold position to aim more accurately. A fast flanker can turn the enemy’s thin rear armor against them.'],
		['2   Declare fire', 'Select a red mech. Lit weapons will fire when you commit. Uncheck a weapon to save ammo or reduce heat. The firing phase resolves after everyone has declared, so an enemy you kill can still hit you.'],
		['3   Close and cool', 'Adjacent units can strike after shooting. End the round in cover or on the mission beacon. Open the combat log to review rolls and damage. Check the objective and round limit before chasing a retreating target.'],
	]],
	['Movement', [
		['Initiative', 'Both sides roll two six-sided dice each round. High roll moves last. Pick a different ready pilot before giving an order. The order bar shows remaining turns. Select a friendly name to swap or an enemy name to inspect. If numbers are uneven the larger force may have to move several machines at once.'],
		['Movement points', 'Walking forward one level hex or turning one side costs 1 MP. Walk backward on level terrain. Running buys 50% more points, rounded up. Standing up costs points and a piloting check. Use the facing controls to pivot or choose the final direction of a route.'],
		['Terrain', 'Add the elevation change and 1 MP for rough ground, water or woods, 2 for dense forest. Rock spires block ground movement. Jump jets clear obstacles and let you land facing any way, at a cost of at least three heat. Water disables leg jets. Entering water risks a fall.'],
		['Charge or drop', 'Mark an enemy that has already moved with a charge or jump attack when an amber cross appears. This replaces shooting and resolves during physical combat. The collision harms both machines. A missed drop can cause a fall.'],
		['Risk', 'Distance traveled makes you harder to hit. Moving also adds to your own attack number. Walking adds 1, running 2, jumping 3. Falls can damage armor and injure pilots. Choose Prone to drop voluntarily for 1 MP and 1 heat. Prone machines can attempt to stand on their next move.'],
	]],
	['Combat', [
		['Accuracy', 'Roll at least the attack number on two dice. Start with gunnery, then add range, movement, terrain, damage and heat modifiers. Medium range adds 2, long range adds 4. Inside a listed minimum range, each hex closer adds 1, starting at the minimum itself.'],
		['Sight and arcs', 'A ridge or three points of intervening foliage blocks direct fire. Woods count once, dense forest twice. Partial cover can shield the legs. Twist one side to bring guns to bear. Arm weapons reach farther around the flank.'],
		['Split fire', 'Assign weapons to a first target, then use Split to direct remaining mounts at another. Secondary targets are harder to hit. A weapon committed to firing cannot be used for a punch with that arm.'],
		['Disabled targets', 'Against a shutdown or unconscious machine you may aim direct guns at a specific section. A second roll of 6–8 hits that location. A head shot trades the normal accuracy bonus for a penalty. Select Aim to clear the choice.'],
		['Impact', 'Missiles roll for cluster size. Fire strips local armor first, then internal structure. Damage can destroy equipment, ignite magazines or pass into the torso. Destroy the cockpit or core to take a mech down. A heavy hit or damaged leg can force a piloting check.'],
		['Improvised clubs', 'In woods or on a detached limb, give up this round’s attacks to take a club. Keep both hands intact and leave arm guns idle to swing forward next round. A tree breaks on its first hit. Punching or pushing drops the club.'],
		['Heat', 'Sinks remove heat each round. Each 5 heat slows walking. At 8, 13, 17 and 24 heat your aim worsens. From 14 you risk shutdown. From 19 ammunition can explode. Skip a volley to vent. The roster lets you order a shutdown at round end. The reactor tries to restart at the next heat phase.'],
	]],
	['Career', [
		['Your charter', 'Win eight contracts on at least four different worlds within 180 days. The company can continue beyond the final score. Travel, work in the yard and contracts consume days. Check the ledger before payroll.'],
		['Whose frontier?', 'The Kiln Union controls the foundries, the Vela Directorate polices the lanes and the Oriel Pact guards the water. Defend a port to fortify it. Invaders must breach a garrison before they can change the flag. Even a withdrawal has consequences.'],
		['Keep a reserve', 'Hire alternates for injured pilots and spend experience to lower skill numbers. Assign a pilot, repair and arm each active mech before deploying. A specialist costs wages but can save days of recovery. Negotiate salvage to build an armory at the cost of some pay.'],
		['Autosave', 'Orders and company changes save locally on this device. Use the pause menu to leave a sortie and continue from the title. Instant Action has a separate slot.'],
	]],
	['Controls', [
		['Maps', 'Drag the battlefield or star chart to pan. Pinch, roll the wheel or use + and − to zoom. Tap a world to plot a jump, or a hex to plan an order. Confirm in the command panel.'],
		['Battle camera', 'Follow frames each move and volley. Pan or zoom to switch to Free and keep your own view. Tap the zoom number to fit the board or Free to resume following.'],
		['Keyboard', 'Arrows navigate. Enter or Space selects. WASD pans maps, + and − zoom, Home fits the map. M focuses the battlefield cursor. I opens the roster. Tab cycles controls. Page Up and Page Down scroll. Esc goes back. P pauses.'],
		['Controller', 'Use the D-pad or left stick to navigate, A to select and B to go back. X focuses the battlefield cursor. Y opens the roster. Bumpers step through controls. Triggers zoom. The right stick pans maps and scrolls logs. Click it to fit the map. Menu pauses.'],
	]],
] as const;

export const guide = function (page: number, select: (index: number) => void) {
	const content = pages[page];
	return html`<div class="chapters">${[...pages.map(item => item[0]), 'Arsenal'].map((label, i) =>
		html`<button class=${page === i ? 'chosen' : ''} @click=${() => select(i)}>${label}</button>`)}</div>
		<div class="prose">${content ? content[1].map(([title, text]) =>
			html`<h3>${title}</h3><p>${text}</p>`) : html`
			<p>Damage per shot or missile · heat · short / medium / long range · minimum · magazine</p>
			${arsenal.map(key => {
				const w = weapons[key];
				return html`<div class="spec-line"><strong>${w.name}</strong> ${w.rack ? w.rack + ' × ' : ''}${w.damage} · +${w.heat} · ${w.range.join('/')} · ${w.min} · ${w.ammo || '∞'}</div>`;
			})}`}</div>`;
};
