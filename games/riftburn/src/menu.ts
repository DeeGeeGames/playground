import { createSaveSlot } from '../../../shared/save-slot';
import { html, render, type TemplateResult } from 'lit-html';
import { label, type Action, type Device } from './input';
import { cost, district, upgrades, type Run, type Skill } from './model';

export type Screen =
	| 'home'
	| 'fight'
	| 'guide'
	| 'rules'
	| 'settings'
	| 'pause'
	| 'quit'
	| 'choose'
	| 'lost'
	| 'clear'
	| 'won';
export interface Profile {
	music: number;
	effects: number;
	reduced: boolean;
	hard: boolean;
	best: number;
	bestHard: number;
	clears: number;
}
export const record = function (p: Profile, hard: boolean) {
	return hard ? p.bestHard : p.best;
};
export const openProfile = function () {
	const slot = createSaveSlot('riftburn.profile');
	const p = {
		music: 70,
		effects: 80,
		reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
		hard: false,
		best: 0,
		bestHard: 0,
		clears: 0,
	};
	const session = { profile: p, available: true, save: () => slot.write(JSON.stringify(p)) };
	const protect = function () {
		slot.protect();
		session.available = false;
		return session;
	};
	try {
		const raw = slot.read();
		if (raw === null) return session;
		const value: unknown = JSON.parse(raw);
		if (!value || typeof value !== 'object' || Array.isArray(value)) return protect();
		for (const key of ['music', 'effects', 'best', 'bestHard', 'clears'] as const) {
			const n: unknown = Reflect.get(value, key);
			if (
				typeof n === 'number' &&
				Number.isSafeInteger(n) &&
				n >= 0 &&
				(n <= 100 || (key !== 'music' && key !== 'effects'))
			)
				p[key] = n;
			else if (n !== undefined) protect();
		}
		for (const key of ['hard', 'reduced'] as const) {
			const b: unknown = Reflect.get(value, key);
			if (typeof b === 'boolean') p[key] = b;
			else if (b !== undefined) protect();
		}
	} catch {
		return protect();
	}
	return session;
};

export interface View {
	screen: Screen;
	device: Device;
	profile: Profile;
	run: Run;
	focus: number;
	paused: boolean;
	high: boolean;
}
const icons: Record<Skill, string> = {
	salvo: 'M5 37L40 7 26 35 19 27ZM26 39L44 21 37 42Z',
	orbit: 'M24 1L30 15 45 11 37 24 47 33 31 33 24 47 18 33 2 36 11 23 3 10 19 16Z',
	prism: 'M3 22H16L39 4 44 9 27 24 44 39 39 44 16 27H3Z',
	crush: 'M3 10L20 23 14 2 28 19 42 7 34 25 47 24 29 37 45 44 3 44 19 36Z',
	core: 'M29 0L6 27 21 26 16 48 42 15 26 19Z',
	guard: 'M24 2L43 9V24Q42 37 24 47Q6 37 5 24V9ZM24 9V39Q35 32 36 23V14Z',
	flame: 'M23 1Q38 13 32 23L42 16Q48 39 24 46Q1 43 6 19L15 25Q12 13 23 1',
	comet: 'M0 36L23 10A15 15 0 1 1 40 34L14 48 25 35 3 44 19 25ZM24 19A9 9 0 1 0 42 19 9 9 0 1 0 24 19',
	leech: 'M24 1Q59 42 24 47Q-10 42 24 1ZM13 26Q8 38 25 40Q14 37 13 26Z',
	storm: 'M24 15L34 24 24 33 14 24ZM8 5L14 8Q0 24 14 40L8 43Q-8 24 8 5ZM40 5L34 8Q48 24 34 40L40 43Q56 24 40 5Z',
	heart: 'M24 12C8 -8 -10 14 10 31L24 44 38 31C58 14 40 -8 24 12',
};
const icon = function (skill: Skill) {
	return html`<svg aria-hidden="true" viewBox="0 0 48 48">
		<path fill="currentColor" fill-rule="evenodd" d=${icons[skill]} />
	</svg>`;
};
const guide = function (d: Device) {
	const row = function (a: Action, name: string) {
		return html`<p><kbd>${label(d, a)}</kbd>${name}</p>`;
	};
	return html`<div class="guide">
			<div>
				<h3>Movement</h3>
				<p><kbd>${d === 'pad' ? 'LS' : d === 'touch' ? 'Stick' : 'WASD'}</kbd>Move & steer</p>
				${row('jump', 'Jump twice')}${row('fly', 'Toggle flight')}${row('dash', 'Dash through danger')}
			</div>
			<div>
				<h3>Combat</h3>
				${row('melee', 'Hold for combos')}${row('beam', 'Hold for beam')}
				${row('shield', 'Hold to reflect')}${row('charge', 'Hold to power up')}${row('burn', 'Spend life to burn')}
			</div>
		</div>
		<p class="note">
			Dash upward past 45° to fly. Bolts fire automatically.
			${d === 'touch'
				? 'Beams lock onto targets. Turn sideways for a wider view.'
				: d === 'pad'
					? 'Beams lock on. Use the right stick to aim manually. Menu pauses.'
					: 'Left click for fists, right click to aim and fire. Esc pauses.'}
		</p>`;
};
const rules = function (v: View) {
	const s = v.run;
	const key = function (a: Action) {
		return label(v.device, a);
	};
	return html`<div class="rules">
		<p>
			<strong>Survive</strong>Hold each district for 60 seconds, then beat its guardian. Gold sparks fly to you and
			level you up.
		</p>
		<p>
			<strong>Power up · ${key('charge')}</strong>Slow and weaken enemy shots. Push foes back and damage those 2+
			levels below you. Release for a stronger pulse.
		</p>
		<p>
			<strong>Stay charged</strong>Full power hits harder. Land combos to refill. Empty the gauge and crash for 12 life.
			Charge to 20 to recover.
		</p>
		<p>
			<strong>Beam clash · ${key('beam')}</strong>Meet a guardian’s ray with your beam. Tap ${key('burn')} to trade
			${v.paused ? cost(s) : 12} life for four seconds of power. Stronger below 30% life.
		</p>
	</div>`;
};
interface Choice {
	label: string;
	detail?: string;
	card?: Skill;
}
export const menuItems = function (v: View): Choice[] {
	const p = v.profile;
	switch (v.screen) {
		case 'home':
			return [
				{ label: p.hard ? 'Start overdrive' : 'Start run' },
				{ label: 'How to play' },
				{ label: 'Settings' },
				{ label: 'Back to arcade' },
			];
		case 'pause':
			return [{ label: 'Resume' }, { label: 'How to play' }, { label: 'Settings' }, { label: 'End run' }];
		case 'quit':
			return [{ label: 'Keep fighting' }, { label: 'End run' }];
		case 'guide':
			return [{ label: 'Power & survival' }, { label: 'Back' }];
		case 'rules':
			return [{ label: 'Controls' }, { label: 'Back' }];
		case 'settings':
			return [
				{ label: 'Music', detail: p.music + '%' },
				{ label: 'Effects', detail: p.effects + '%' },
				{ label: 'Motion', detail: p.reduced ? 'Reduced' : 'Full' },
				...(v.paused ? [] : [{ label: 'Difficulty', detail: p.hard ? 'Overdrive' : 'Standard' }]),
				...(document.fullscreenEnabled
					? [{ label: 'Fullscreen', detail: document.fullscreenElement ? 'On' : 'Off' }]
					: []),
				{ label: 'Back' },
			];
		case 'choose':
			return v.run.choices.map(function (card) {
				return { label: upgrades[card][0], card };
			});
		case 'clear':
			return [{ label: 'Next district' }];
		case 'lost':
		case 'won':
			return [{ label: v.screen === 'won' ? 'New run' : 'Try again' }, { label: 'Main menu' }];
		case 'fight':
			return [];
	}
};
const heading = function (v: View) {
	const s = v.run;
	switch (v.screen) {
		case 'settings':
			return 'Settings';
		case 'guide':
			return 'Controls';
		case 'rules':
			return 'Power & survival';
		case 'quit':
			return 'End this run?';
		case 'pause':
			return 'Paused';
		case 'choose':
			return 'Choose a power';
		case 'clear':
			return 'District clear';
		case 'won':
			return 'Rift sealed';
		case 'lost':
			return 'Fallen';
		default:
			return district(s).name;
	}
};
const caption = function (v: View) {
	const s = v.run;
	if (v.screen === 'choose') return 'Level ' + s.level + '   /   Output increased';
	if (v.screen === 'guide' || v.screen === 'rules') return 'Field guide   /   ' + (v.screen === 'guide' ? '01' : '02');
	if (v.screen === 'settings') return 'Riftburn';
	return '0' + (s.stage + 1) + '   /   ' + district(s).name;
};
export const show = function (
	el: HTMLElement,
	v: View,
	activate: (idx: number, delta: number) => void,
	highlight: (idx: number) => void,
) {
	const { screen, run: s, profile: p, device } = v;
	el.hidden = screen === 'fight';
	el.className = screen;
	if (el.hidden) return;
	const home = screen === 'home';
	const best = record(p, p.hard);
	const result = screen === 'clear' || screen === 'won' || screen === 'lost';
	const actions = menuItems(v).map(function (item, index) {
		const skill = item.card;
		let content: TemplateResult;
		if (skill) {
			const level = s.skills[skill];
			content = html`${icon(skill)}<small>${level ? 'Rank ' + (level + 1) : 'New'}</small><b>${item.label}</b
				><span>${upgrades[skill][1]}</span>`;
		} else if (item.detail) {
			content = html`<span>${item.label}</span><b>‹ ${item.detail} ›</b>`;
		} else content = html`${item.label}`;
		return html`<button
			class=${(index === v.focus ? 'active ' : '') + (item.detail ? 'adjust' : '')}
			tabindex=${index === v.focus ? 0 : -1}
			@pointermove=${function (e: PointerEvent) {
				if (e.pointerType === 'mouse') highlight(index);
			}}
			@click=${function (e: MouseEvent) {
				const box =
					e.currentTarget instanceof HTMLElement ? e.currentTarget.querySelector('b')?.getBoundingClientRect() : null;
				activate(index, item.detail && box && e.clientX > 0 && e.clientX < box.left + box.width / 2 ? -1 : 1);
			}}
		>
			${content}
		</button>`;
	});
	render(
		html`<div class="panel">
				${home
					? html`<h1><img src="./logo.webp" alt="Riftburn" /></h1>`
					: html`<small>${caption(v)}</small>
							<h2>${heading(v)}</h2>`}
				${screen === 'guide' ? guide(device) : screen === 'rules' ? rules(v) : ''}
				${screen === 'quit' ? html`<p>All powers from this run will be lost.</p>` : ''}
				${result
					? html`<p class="ending">
								${screen === 'clear'
									? 'Power restored. Recover up to 30 life for the next fight.'
									: screen === 'won'
										? 'The last guardian falls. For the first time in years, the city sees the dawn.'
										: 'The horde advances. Your next run starts in the Furnace.'}
							</p>
							<div class="stats">
								<span>Score<b>${s.score}</b></span
								><span>Defeated<b>${s.kills}</b></span
								><span>Best chain<b>${s.best}</b></span>
							</div>
							${screen !== 'clear' && v.high ? html`<small>New record</small>` : ''}`
					: ''}
				<div class="choices">${actions}</div>
				${home && best ? html`<small class="best">Best ${best.toLocaleString()} / Clears ${p.clears}</small>` : ''}
				${screen === 'pause' ? html`<p class="note">Level ${s.level} / ${s.kills} defeated / ${s.score} pts</p>` : ''}
			</div>
			${device === 'touch'
				? ''
				: html`<footer>
						<kbd>${device === 'pad' ? '✚' : screen === 'choose' ? '←→ ↑↓' : '↑↓'}</kbd> Move
						<kbd class="confirm">${device === 'pad' ? 'A' : 'Enter'}</kbd> Select
						${home || screen === 'choose' || screen === 'clear'
							? ''
							: html`<kbd>${device === 'pad' ? 'B' : 'Esc'}</kbd> Back`}
					</footer>`}`,
		el,
	);
};
