import { html, nothing } from 'lit-html';
import { faction, income } from './campaign';
import { roundLimit, stats } from './combat';
import { quantity, type Session } from './state';
import { banner, brand, buttonsFor, hero } from './ui';

export const campaignMenu = function (s: Session) {
	const { c, battle, planet, slot } = s;
	const button = buttonsFor(s);
	const close = button('close', '', 'close', 'square close');
	const back = button('cancel', 'Return', 'back');
	const settings = button('settings', 'Settings');
	const help = button('help', 'Field manual', 'log');
	const title = button('title', 'Title screen', 'back');
	const exit = button('exit', 'Playground', 'back');
	const activation = s.mode === 'pad' && !navigator.userActivation?.hasBeenActive
		? html`<p>Some browsers need a tap or key press for audio and fullscreen.</p>`
		: nothing;
	const turn = c.lastStand?.round ?? c.round;
	const saved = s.saved ? 'Campaign autosaved' : 'This session only';
	const retry = s.changedElsewhere ? html`<p>Another tab changed the save. Reload to open that campaign. This session will be lost.</p>`
		: !s.saved && slot === 'campaign' ? button('save', 'Retry save') : nothing;
	switch (s.modal) {
		case 'title': {
			const complete = c.winner !== null;
			const phase = complete ? (c.winner === 0 ? 'Galaxy united' : 'Empire fallen')
				: battle ? (battle.theater === 'space' ? 'Orbit' : 'Surface') + ' · ' + planet.name
				: c.active === 0 ? 'Star chart' : 'Rival turn';
			return html`<div class="mast">${brand}<div>Galaxy Conquest</div></div>
				<div class="home-actions">
					${s.hasCampaign ? button('continue', html`<span>${complete ? 'View outcome' : 'Continue'}
						<small>${phase} · Turn ${turn} · ${c.difficulty}</small></span>`, 'go', 'primary') : nothing}
					${slot === 'failed' ? html`<p>Campaign unreadable. Your save is untouched.</p>
						${button('retry', 'Retry load', 'next', 'primary')}` : nothing}
					${retry}${button('new', 'New campaign', 'world', slot === 'empty' ? 'primary' : '')}
					<div class="pair">${help}${settings}</div>
					<div class="pair">${button('credits', 'Credits')}${exit}</div>
					${s.usingPad ? html`<small>${s.mode === 'pad' ? 'D-pad · A select · B back' : 'Arrows · Enter select · Esc back'}</small>` : nothing}
				</div>`;
		}
		case 'menu':
			return html`${brand}<p>${saved} · ${c.difficulty} · ${c.size} worlds</p>
				${button('resume', 'Resume', 'go', 'primary')}${retry}${help}${settings}
				${button('new', 'New campaign', 'world')}${title}${exit}`;
		case 'settings':
			return html`<h2>Settings</h2>${close}
				<p>Press a volume button to cycle from off to level 3.</p>
				<div class="pair">
					${button('music', 'Music ' + ['off', '1', '2', '3'][s.music])}
					${button('sound', 'FX ' + ['off', '1', '2', '3'][s.sound])}
				</div>
				${button('fast', 'Battle speed · ' + (s.fast ? 'Fast' : 'Standard'))}
				${button('delegateSafe', 'Delegate safe wins · ' + (s.delegateSafe ? 'On' : 'Off'))}
				<p>Let officers fight new battles they can win without losing a unit. You still review each result.</p>
				${document.fullscreenEnabled ? button('fullscreen', document.fullscreenElement ? 'Windowed' : 'Fullscreen', 'center') : nothing}
				${activation}${help}${back}`;
		case 'credits':
			return html`${brand}<h2>Credits</h2><h3>DeeGee Games</h3>
				<p>Game design, pixel art, music and sound</p>
				<h3>Built with</h3><p>ECSpresso · lit-html · Bun</p>
				<h3>Type</h3><p>Barlow and Barlow Condensed<br>© 2017 The Barlow Project Authors<br>SIL Open Font License 1.1</p>
				${back}`;
		case 'replace':
			return html`<h2>Replace campaign?</h2>
				<p>${slot === 'failed' || slot === 'temporary'
					? 'The original save could not be loaded. Replacing it will erase it permanently.'
					: 'Your current campaign and its progress will be lost.'}</p>
				${button('cancel', 'Keep current campaign', 'back', 'primary')}${button('replace', 'Replace and start')}`;
		case 'rematch':
			return html`<h2>Replay this galaxy?</h2>
				<p>Start again on the same ${c.size} worlds at ${c.difficulty} difficulty. Your current result and log will be replaced.</p>
				${button('cancel', 'Keep result', 'back', 'primary')}${button('replay', 'Replay from turn 1', 'world')}`;
		case 'leave':
			return html`<h2>Leave without saving?</h2><p>Your latest progress will be lost if you leave the game.</p>
				${button('cancel', 'Stay', 'back', 'primary')}${button('leave', 'Leave game')}`;
		case 'new':
			return html`<h2>New campaign</h2>
				<p>Unite every world under the Sol Accord. Set course from your homeworld with a ship to clear orbit and a mech to take the surface.</p>
				<small>Galaxy size</small>
				<div class="pair">
					${[9, 12, 15].map(n => button('size' + n, n + ' worlds', undefined, s.size === n ? 'choice' : ''))}
				</div>
				<small>Difficulty</small>
				<div class="pair">
					${['cadet', 'captain', 'admiral'].map(d => button(d, d, undefined, s.difficulty === d ? 'choice' : ''))}
				</div>
				<p>
					${s.difficulty === 'captain' ? 'Equal income for all forces.' : s.difficulty === 'cadet' ? 'You earn 2 extra credits per turn.' : 'Each rival earns 2 extra credits per turn.'}
				</p>
				${slot === 'failed' || slot === 'temporary'
					? html`<p>Play without saving to protect the unreadable campaign.</p>
						${button('temporary', 'Play without saving', 'go', 'primary')}${button('start', 'Replace unreadable save…')}`
					: button('start', s.hasCampaign ? 'Replace campaign…' : 'Start campaign', 'go', 'primary')}
				${button('cancel', 'Cancel')}`;
		case 'help':
			return html`<h2>Field manual</h2>
				${close}
				<h3>Take every world</h3>
				<p>
					You command the teal Sol Accord. Select your planet and set course for a linked world. Load a ship and a
					mech to invade. Leave defenders behind or build replacements.
				</p>
				<p>
					Use ⇄ to cycle formations. Each letter marks a unit's starting hex. F is Frigate, C is Cruiser,
					S is Scout and T is Titan. The gold lead starts closest to the enemy and acts first on Auto.
				</p>
				<p>
					Each departure costs one order. After a transfer or conquest, both ports can still build but cannot launch again this turn. Begin each turn with
					two orders plus one per four worlds. Build up to four ships and four mechs per planet. Income includes a
					4 credit stipend.
				</p>
				<h3>Know your rivals</h3>
				<p>Ember raids weak orbits with Frigates and Titans. Violet targets rich worlds with Cruisers and Scouts.
					Watch for extra defenders at +4 worlds.</p>
				<h3>Break orbit, then land</h3>
				<p>
					Move to a blue hex or pivot 60° with ↶ ↷. Moving sets your facing and spends your pivot. Attack once or
					guard to block 2 damage. Ending your turn guards all unused units. Defending Cruisers and Titans start on Guard if another ship or mech fights alongside them in the same battle. Guard ends when their turn starts. Defenders hold after ${roundLimit}
					rounds.
				</p>
				<p>
					Fire into gold broadside arcs for full power. Bow and stern guns hit at half power. A rear hit adds 2
					damage. Mechs face their shots. Rock cover (◆) blocks 2 damage beyond one hex. Scouts get +1 up close.
					Every hit deals at least 1 damage. Survivors repair after battle.
				</p>
				<p>A preview shows how many enemies could hit you next turn and the strongest single hit.
					It assumes they can move or pivot and you don't guard. Preview a shot to account for a kill
					or a mech turning. Other orders can change the risk.</p>
				<h3>Controls</h3>
				<p>Drag or pinch to explore. Tap twice to confirm a target. Use +/− or scroll to zoom.</p>
				<p>
					D-pad or arrows to navigate, A / Enter to select, B / Esc to cancel, X / Tab for actions, Y / E to end
					turn, bumpers / Q R to cycle. Right stick pans, triggers zoom. Start / P opens the menu. Use up and down
					to scroll this manual.
				</p>
				${button('cancel', 'Return', 'back')}`;
		case 'log': {
			const log = c.lastStand?.log ?? c.log;
			return html`<h2>Campaign log</h2>${close}
				${c.winner === null && !c.lastStand ? html`<p>${c.credits[0]} credits · +${income(c, 0)} per turn</p>` : nothing}
				${([0, 1, 2, -1] as const).map(f => html`<div class="tally">${banner(f)}<strong>${quantity(c.planets.filter(a => a.owner === f).length, 'world')}</strong></div>`)}
				<h3>${c.lastStand ? 'Last stand · ' : ''}Turn ${turn} · ${c.difficulty}</h3>
				${log.length ? log.map(l => html`<p>${l}</p>`) : html`<p>The galaxy is divided. Take all ${c.size} worlds for the Sol Accord.</p>`}
				${back}`;
		}
		case 'finish': {
			const stand = c.lastStand;
			const winner = c.winner;
			if (winner === null) return nothing;
			const fleet = c.planets.flatMap(p => p.roster);
			const ships = fleet.filter(k => stats[k].theater === 'space').length;
			const lastWorld = c.finalWorld === undefined ? undefined : c.planets[c.finalWorld];
			return html`${hero}<small>Turn ${turn} · ${c.difficulty}</small>
				<h2>${winner === 0 ? 'Galaxy united' : 'Empire fallen'}</h2>
				${stand ? html`<p>${faction[stand.rival]} took your last world, <strong>${c.planets[stand.world]?.name}</strong>, on turn ${stand.round}.</p>` : nothing}
				<p>${winner === 0 ? (lastWorld ? lastWorld.name + ' was the last to fall. ' : '') + 'The Sol Accord holds all ' + c.size + ' worlds with ' + quantity(ships, 'ship') + ' and ' + quantity(fleet.length - ships, 'mech') + '.'
					: faction[winner] + ' united all ' + c.size + ' worlds on turn ' + c.round + '.'}</p>
				${button('new', 'New campaign', 'world', 'primary')}
				${button('rematch', 'Replay this galaxy', 'next')}
				<div class="pair">${button('log', 'Log', 'log')}${title}</div>`;
		}
		default:
			return nothing;
	}
};
