import { html, nothing, render, type TemplateResult } from 'lit-html';
import type { Art, Relic } from './contract';
import { type Button, type Device, prompts } from './input';
import {
	arts, blessings, catalog, chamber, draft, duration, modeName, modes, names, nextRoom, nextStage,
	paths, perks, region, relics, schools, utc, type Mode, type Offer, type Run,
} from './journey';
import { feats } from './mastery';
import { specialNames } from './sword';
import { trials, type Trial } from './trials';
import type { Profile } from './save';

type Page = 'trials' | 'title' | 'modes' | 'style' | 'replace' | 'shrine' | 'starters' | 'records' | 'settings' | 'pause' | 'guide'
	| 'reward' | 'loss' | 'win' | 'inventory' | 'play';
interface Navigation {
	trial: (t: Trial) => void;
	begin: (mode: Mode, art: Art, threat: number) => void;
	resume: (checkpoint: Run) => void;
	continue: () => void;
	take: (offer: Offer) => void;
	leave: () => void;
	persist: () => void;
	refresh: () => void;
	sound: (name: 'select' | 'confirm' | 'reward' | 'cancel') => void;
	full: () => void;
}
type Content = string | TemplateResult;
interface Entry {
	label: Content;
	action: () => void;
	adjust?: (direction: number) => void;
}
const entry = function(label: Content, action: () => void) { return { label, action }; };
const tag = function(name: string) { return html`<kbd>${name}</kbd>`; };
const icon = function(id: Relic) {
	const index = relics.indexOf(id);
	return html`<i class="relic" style="background-position:${index % 6 * 20}% ${Math.floor(index / 6) * 100 / 3}%"></i>`;
};
const heading = function(kicker: string, title: string, sub = '') {
	return html`<header><small>${kicker}</small><h1>${title}</h1>${sub ? html`<p>${sub}</p>` : nothing}</header>`;
};
const row = function(left: Content, right: Content) { return html`<span>${left}</span><b>${right}</b>`; };
const guide = function(device: Device) {
	const p = prompts[device];
	const side = device === 'keys' ? 'A / D' : 'Stick';
	const controls = [
		[side, 'Move', 'Hold down and jump to drop'],
		[p.light, 'Cut', 'Hold for a three-hit string'],
		[p.heavy, 'Lift', 'Neutral or up to launch'],
		[p.jump, 'Jump', 'Jump again in midair'],
		[p.dash, 'Dash', 'Last-instant slip +10 focus'],
		[p.parry, 'Parry', 'Tap just before impact'],
		[p.burst, 'Burst', 'Spend 100 focus'],
		[p.flask, 'Flask', 'One heal per region'],
	];
	const chains = [
		['Skyfall', p.heavy + '  ›  ' + p.jump + '  ›  ' + p.light + '  ›  ' + p.heavy, 'Launch, jump on hit, cut and slam for +15 focus.'],
		['Riposte', p.parry + '  ›  ' + p.light, 'Parry the flash, then strike. Reflect shots the same way.'],
		['Lunge', 'Forward  +  ' + p.heavy, 'Close the gap and break a guard.'],
		['Sweep', 'Down  +  ' + p.light, 'Catch a pack at your feet.'],
	];
	return html`<div class="guide"><div>${controls.map(([key, name, help]) => html`
		<div>${tag(key ?? '')}<strong>${name}</strong><span>${help}</span></div>`)}</div>
		<div>${chains.map(([name, combo, help]) => html`<div><strong>${name}</strong><b>${combo}</b><p>${help}</p></div>`)}</div>
	</div>`;
};
const modeTips = {
	story: 'Hunt the keepers. Keep your ash when you fall.',
	daily: 'A new seed each UTC day. No blessings.',
	rush: 'Beat four keepers against the clock. No blessings.',
	dojo: 'Endless sparring. Your saved hunt stays safe.',
};
const routeLabel = function(r: Run, offer: Offer) {
	const [title, desc] = catalog[offer.id];
	const route = paths[offer.path];
	const rank = r.relics[offer.id] ?? 0;
	return html`<small>${nextRoom(r) === 4 ? 'Keeper' : route[0]}  ·  +${offer.count} rank${offer.count > 1 ? 's' : ''}</small>
		${icon(offer.id)}<strong>${title}${rank ? '  ' + rank + ' → ' + (rank + offer.count) : ''}</strong>
		<p>${desc}</p><b>${route[1]}</b>`;
};
const specials = { moon: 'Three piercing blades', gale: 'Rising air combo', thorn: 'Three-hit counter' };
const settings = ['music', 'sfx', 'rumble', 'shake', 'numbers'] as const;
const settingsNames = { music: 'Music', sfx: 'Effects', rumble: 'Controller vibration', shake: 'Camera shake', numbers: 'Damage numbers' };

export class Menu {
	page: Page = 'title';
	device: Device = 'keys';
	run: Run | null = null;
	earned: Relic[] = [];
	private parent: Page = 'title';
	private cursor = 0;
	private entries: Entry[] = [];
	private back = () => {};
	private mode: Mode = 'story';
	private art: Art = 'moon';
	private threat = 0;
	private index = 0;
	private readonly root: HTMLElement;
	private readonly data: Profile;
	private readonly nav: Navigation;

	constructor(root: HTMLElement, data: Profile, nav: Navigation) {
		this.root = root;
		this.data = data;
		this.nav = nav;
	}

	show(page: Page, cursor = 0) {
		this.page = page;
		this.cursor = cursor;
		this.index = 0;
		this.draw();
		this.nav.refresh();
	}

	private select(i: number, sound = true) {
		if (!this.entries.length) return;
		const value = (i + this.entries.length) % this.entries.length;
		if (sound && value !== this.cursor) this.nav.sound('select');
		this.cursor = value;
		this.root.querySelectorAll('nav button').forEach((el, i) => el.classList.toggle('selected', i === value));
	}

	handle(key: Button) {
		if (key === 'pause' || key === 'back' || key === 'dash') {
			this.nav.sound('cancel');
			this.back();
		} else if (key === 'ok' || key === 'jump' || key === 'light') {
			this.activate(this.cursor);
		} else if (key === 'up' || key === 'down' || key === 'right' || key === 'left') {
			const delta = key === 'up' || key === 'left' ? -1 : 1;
			const adjust = this.entries[this.cursor]?.adjust;
			const horizontal = key === 'left' || key === 'right';
			const grid = (this.page === 'trials' || this.page === 'starters') && !this.root.closest('.portrait');
			if (horizontal && grid) this.select(this.cursor + delta * 4);
			else if (horizontal && adjust) adjust(delta);
			else this.select(this.cursor + delta);
		} else if (key === 'heavy' && this.page === 'reward') this.reroll();
		else if (key === 'heavy' && this.page === 'style' && this.mode === 'story') this.changeThreat();
	}

	private changeThreat() {
		this.threat = (this.threat + 1) % (this.data.highest + 1);
		this.nav.sound('select');
		this.draw();
	}

	private activate(i: number) {
		const item = this.entries[i];
		if (!item) return;
		this.nav.sound('confirm');
		item.action();
	}

	private reroll() {
		if (!this.run?.rolls) return;
		this.run.rolls--;
		this.run.refresh++;
		this.nav.persist();
		this.nav.sound('reward');
		this.show('reward');
	}

	private list(entries: Entry[], style = '') {
		this.entries = entries;
		return html`<nav class=${style}>${entries.map(({ label }, i) => html`
			<button @pointermove=${(e: PointerEvent) => { if (e.pointerType === 'mouse') this.select(i); }}
				@click=${() => this.activate(i)}>${label}</button>`)}
		</nav>`;
	}

	private inner(page: Page) {
		const p = this.data;
		const r = this.run;
		const jump = (label: string, target: Page) => entry(label, () => this.show(target));
		const sub = (label: string, target: Page) => entry(label, () => {
			this.parent = page;
			this.show(target);
		});
		const title = () => this.show('title');
		const unlock = this.earned.length ? html`<span class="unlock">New at the shrine  ·  ${this.earned.length > 1 ? this.earned.length + ' heirlooms' : this.earned.map(id => catalog[id][0])}</span>` : nothing;
		const home = () => { this.nav.leave(); title(); };
		this.back = title;
		switch (page) {
			case 'title': {
				this.back = () => {};
				const saved = p.checkpoint;
				const entries = [jump(saved ? 'New hunt' : 'Begin hunt', 'modes'), jump('Shrine', 'shrine'),
					jump('Chronicle', 'records'), sub('Move list', 'guide'), sub('Options', 'settings')];
				if (saved) entries.unshift(entry(html`Continue <span>${saved.stage + 1} – ${saved.room + 1}</span>`, () => this.nav.resume(saved)));
				return html`<div class="title-area"><div class="logo"></div>${this.list(entries, 'main-list')}</div>`;
			}
			case 'modes':
				return html`${heading('The mountain awaits', 'Choose a hunt')}
					${this.list([...modes.map(mode => entry(row(names[mode], modeTips[mode]), () => {
						this.mode = mode;
						this.show('style');
					})), entry(row('Sword trials', 'Eight fixed challenges. Keep your campaign save.'), () => this.show('trials'))], 'wide hunts')}
					`;
			case 'trials':
				this.back = () => this.show('modes', 4);
				return html`${heading('First clear  ·  15 ash each', 'Sword trials', 'Fixed sword arts and relics. Start with full focus and an empty flask.')}
					${this.list(trials.map((t, i) => entry(html`${icon(t.icon)}<span>${t.name}<p>${t.objective}${t.goal === 'survive' ? '' : ' · ' + t.limit + 's'}</p></span>
						<b>${p.times[i] ? '✓ ' + duration(p.times[i] ?? 0) : schools[t.art].name}</b>`, () => this.nav.trial(t))), 'heirlooms')}`;
			case 'style': {
				this.back = () => this.show('modes', modes.indexOf(this.mode));
				return html`${heading(this.mode === 'daily' ? 'Daily hunt  ·  ' + utc() : names[this.mode], 'Choose a sword art',
					this.mode === 'story' ? region(0).line : modeTips[this.mode])}
					${this.list(arts.map(art => entry(html`${icon(schools[art].icon)}<strong>${schools[art].name}</strong>
						<p>${schools[art].text}</p><b>${specialNames[art]}  ·  ${specials[art]}</b>`, () => {
						this.art = art;
						if (p.checkpoint && this.mode !== 'dojo') this.show('replace');
						else this.nav.begin(this.mode, art, this.threat);
					})), 'cards arts')}
					<p>↓ + ${prompts[this.device].heavy}  ·  25 focus${p.starter && this.mode === 'story' ? '     /     ' + catalog[p.starter][0] + ' equipped' : ''}</p>
					${p.highest && this.mode === 'story' ? html`<button class="extra" @click=${() => this.changeThreat()}>${tag(prompts[this.device].heavy)} Ascension ${this.threat}  ·  +${this.threat * 25}% score</button>` : nothing}`;
			}
			case 'replace':
				this.back = () => this.show('style', arts.indexOf(this.art));
				return html`${heading('A hunt is in progress', 'Replace checkpoint?', 'Starting over will end your saved hunt. Shrine blessings and ash stay with you.')}
					${this.list([entry('Go back', this.back), entry('Replace and start', () => this.nav.begin(this.mode, this.art, this.threat))])}`;
			case 'settings':
				this.back = () => this.show(this.parent);
				return html`${heading('Options', 'Sound & display')}
					${this.list([...settings.map(key => {
						const adjust = (delta: number) => {
							if (key === 'music' || key === 'sfx') p[key] = (p[key] + delta + 11) % 11;
							else p[key] = !p[key];
							this.nav.persist();
							this.nav.sound('select');
							this.draw();
						};
						const value = p[key];
						const label = typeof value === 'boolean' ? value ? 'On' : 'Off' : value * 10 + '%';
						return { label: row(settingsNames[key], '‹  ' + label + '  ›'), action: () => adjust(1), adjust };
					}), entry('Toggle fullscreen', this.nav.full)], 'options')}`;
			case 'guide':
				this.back = () => this.show(this.parent);
				return html`${heading('Sword manual', 'Move list', this.device === 'keys' ? 'Move with WASD or arrows. Left click to cut, right click for heavy, middle click to parry.' : 'Cut through a guard with heavy attacks. Keepers can stagger but cannot be launched.')}
					${guide(this.device)}<div class="lesson">↓ + ${prompts[this.device].heavy}  ·  25 focus  ·  ${r ? specialNames[r.art] + '  ·  ' + specials[r.art] : 'Use your sword art on the ground'}</div>${this.list([entry('Return', this.back)], 'short')}`;
			case 'starters':
				this.back = () => this.show('shrine', 4);
				return html`${heading('Shrine  ·  Starting relics', 'Heirlooms', 'Clear a room with the feat to unlock its relic. Equip one for your next Pilgrimage.')}
					${this.list(feats.map(f => {
						const owned = p.unlocked.includes(f.id);
						const equipped = p.starter === f.id;
						return entry(html`${icon(f.id)}<span>${catalog[f.id][0]}
							<p>${owned ? catalog[f.id][1] : f.task}</p></span><b>${equipped ? 'Equipped' : owned ? 'Equip' : 'Locked'}</b>`, () => {
							if (!owned) return;
							p.starter = equipped ? null : f.id;
							this.nav.persist();
							this.draw();
						});
					}), 'heirlooms')}`;
			case 'shrine':
				return html`${heading(p.ash + ' ash  ·  Permanent blessings', 'Shrine', 'Earn ash for kills and clears. Score a 12-hit combo or two parries in a room for extra ash.')}
					${this.list([...blessings.map(b => {
						const cost = (p.perks[b] + 1) * 15;
						const capped = p.perks[b] >= 4;
						return entry(html`<span>${perks[b][0]}  ·  ${p.perks[b]}/4</span>
							<span>${perks[b][1]}</span><b class=${cost > p.ash && !capped ? 'dim' : ''}>${capped ? 'Max' : cost + ' ash'}</b>`, () => {
							if (capped || cost > p.ash) return;
							p.ash -= cost;
							p.perks[b]++;
							this.nav.sound('reward');
							this.nav.persist();
							this.draw();
						});
					}), entry(row('Heirlooms', p.starter ? catalog[p.starter][0] : p.unlocked.length + ' / 8 unlocked'), () => this.show('starters'))], 'wide shrine')}<p>Applies to new Pilgrimage runs.</p>`;
			case 'records':
				return html`${heading('Chronicle', 'The wolf’s path')}
					<div class="stats">${[
						['Hunts', p.attempts], ['Victories', p.wins], ['Enemies slain', p.kills], ['Longest combo', p.best],
						['Pilgrimage best', p.highScore], ['Today’s best', p.day === utc() ? p.daily : 0],
						['Boss rush', p.rushTime ? duration(p.rushTime) : '—'], ['Relics', p.collected.length + ' / 24'],
					].map(([title, n]) => html`<div><strong>${n}</strong><small>${title}</small></div>`)}</div>
					${this.list([sub('Relic archive', 'inventory')], 'short')}`;
			case 'inventory': {
				this.back = () => this.show(this.parent);
				const bag = this.parent === 'records' ? null : r?.relics;
				const items = relics.filter(id => bag ? bag[id] : p.collected.includes(id));
				const pages = Math.ceil(items.length / 6);
				const more = (n: number) => { this.index = (this.index + pages + n) % pages; this.draw(); };
				return html`${heading('Effects per rank', bag ? 'Your relics' : 'Relic archive', items.length ? '' : 'Claim a relic after clearing a room.')}
					<div class="archive">${items.slice(this.index * 6, this.index * 6 + 6).map(id => html`<div>${icon(id)}
						<div><strong>${catalog[id][0]}${bag ? '  ×' + bag[id] : ''}</strong><p>${catalog[id][1]}</p></div></div>`)}</div>
					${this.list(pages > 1 ? [{ label: '‹  Page ' + (this.index + 1) + ' / ' + pages + '  ›', action: () => more(1), adjust: more }] : [entry('Return', this.back)], 'short')}`;
			}
			case 'play': return nothing;
		}
		if (!r) return nothing;
		switch (page) {
			case 'pause':
				this.back = this.nav.continue;
				return html`${heading(modeName(r) + '  ·  ' + schools[r.art].name, 'Paused',
					r.trial ? r.trial.objective + '  ·  ' + r.trial.limit + 's' : r.mode === 'dojo' ? 'Practice without losing life.' : 'Continue from the start of this room if you leave.')}
					${this.list([entry('Resume', this.back), sub('Move list', 'guide'), sub('Your relics', 'inventory'),
						sub('Options', 'settings'), entry('Return to title', home)])}`;
			case 'reward': {
				const next = region(nextStage(r));
				const boss = nextRoom(r) === 4;
				const crossed = r.room === 4;
				this.back = home;
				return html`${heading(chamber(r) + ' cleared  ·  ' + r.hp + ' / ' + r.maxHp + ' life  ·  ' + Math.floor(r.focus) + ' focus',
					crossed ? next.name : boss ? next.boss : 'Choose your route',
					crossed ? next.line : boss ? 'Claim a relic before you face the keeper.' : 'Take the relic now and enter the path beneath it. Effects are shown per rank.')}
					${this.list(draft(r).map(o => entry(routeLabel(r, o), () => this.nav.take(o))), 'cards')}
					<div class="extras">${unlock}${crossed ? html`<b>+35 life  ·  Flask refilled</b>` : nothing}
					<button class="extra" ?disabled=${!r.rolls} @click=${() => this.reroll()}>${tag(prompts[this.device].heavy)} Reroll ×${r.rolls}</button></div>`;
			}
			case 'win':
			case 'loss': {
				const won = page === 'win';
				const trial = r.trial;
				if (trial) {
					this.back = () => {
						this.nav.leave();
						this.show('trials', trials.indexOf(trial));
					};
					return html`${heading(trial.name + '  ·  ' + schools[r.art].name, won ? 'Trial complete' : 'Trial failed', trial.objective)}
						<p>${r.elapsed.toFixed(1)} s  ·  ${r.best} hits${r.ash ? '  ·  +15 ash' : ''}</p>
						${this.list([entry('Retry', () => this.nav.trial(trial)), entry('Sword trials', this.back)])}`;
				}
				const mode = r.daily ? 'daily' : r.mode;
				this.back = home;
				return html`${heading(modeName(r) + '  ·  ' + region(r.stage).name + '  ·  ' + chamber(r), won ? 'Dawn restored' : 'The night holds',
					won ? 'You break the mask. For the first time in a hundred years, the mountain casts a shadow.' : 'The mask finds you beneath the pines. The ash you earned survives.')}
					<div class="stats">${[['Score', r.score], ['Combo', r.best], ['Parries', r.parries], ['Ash', '+' + r.ash]].map(([name, value]) => html`
						<div><strong>${value}</strong><small>${name}</small></div>`)}</div>
					<p>${r.kills} slain  ·  ${duration(r.elapsed)}  ·  ${schools[r.art].name}
						${won && mode === 'story' ? '  ·  Ascension ' + p.highest + ' available' : ''}</p>
					${unlock}${this.list([entry('Hunt again', () => this.nav.begin(mode, r.art, r.threat)), entry('Return to title', home)], 'short')}`;
			}
		}
	}

	draw() {
		const page = this.page;
		this.entries = [];
		this.root.className = page;
		if (page === 'reward' && this.run) {
			this.root.style.setProperty('--view', 'url("./' + nextStage(this.run) + '.webp")');
		}
		if (page === 'play') {
			render(nothing, this.root);
			return;
		}
		const main = page === 'title';
		const pad = this.device === 'pad';
		const body = this.inner(page);
		const back = page === 'reward' ? 'Save & leave' : 'Back';
		render(html`<div class="screen">${body}</div>
			<footer>${main ? html`<button @click=${this.nav.full}>⛶  Fullscreen</button>` :
				html`<button @click=${() => this.handle('back')}>${this.device === 'touch' ? nothing : tag(pad ? 'B' : 'Esc')} ${back}</button>`}
				<span>${this.device === 'touch' ? nothing : html`${tag(pad ? '✛' : page === 'trials' || page === 'starters' ? '↑ ↓ ← →' : '↑ ↓')} Navigate &nbsp; ${tag(pad ? 'A' : 'Enter')} Select`}</span>
			</footer>`, this.root);
		this.select(this.cursor, false);
	}
}
