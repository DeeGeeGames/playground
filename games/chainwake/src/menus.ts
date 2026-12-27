import { html, nothing, render, type TemplateResult } from 'lit-html';
import { contracts, haulContract } from './battle';
import { campaignSize, costs, heads, marks, paints, pay, progress, ranks, regions, haulPay, hundredths, legs, maxHull, startRun, type Career, type settle } from './career';
import { clock } from './hud';
import type { Command } from './controls';
import type { Battle } from './rules';

export type Screen = 'title' | 'port' | 'yard' | 'battle' | 'pause' | 'options' | 'book' | 'result' | 'ending' | 'retreat' | 'restart' | 'haul' | 'abandon' | 'reload';
type Action = () => void;
interface Row {
	label: string;
	run: Action;
	value?: string;
	adjust?: (direction: number) => void;
	info?: string;
}

export interface Captain {
	readonly career: Career;
	screen: Screen;
	battle: Battle | null;
	result: ReturnType<typeof settle> | null;
	mission: number;
	open: (screen: Screen) => void;
	back: Action;
	save: Action;
	toast: (message: string) => void;
	sound: (sound: 'confirm' | 'select' | 'deny' | 'buy' | 'back') => void;
}

const glyph = function (pad: string, keys: string) {
	return html`<b class="glyph"><span class="pad">${pad}</span><span class="key">${keys}</span></b>`;
};

const medals = function (flags: number, par: number) {
	return html`<div class="medals">${['Extract', clock(par) + ' or less', '60% hull'].map((text, i) =>
		html`<span class=${flags & (1 << i) ? 'earned' : ''}><i></i>${text}</span>`)}</div>`;
};

const tutorial = [
	['LS', 'WASD', 'Steer', 'Drive in any direction. Let go to coast to a stop.'],
	['RS', 'Mouse / ↑↓←→', 'Aim', 'Choose a direction or let the winch track nearby ships.'],
	['RT', 'Click / Space', 'Cast', 'Tap to strike twice. Hold to tow. Steer the gold chain across ships, then release to hit every marked hull.'],
	['LT', 'Shift / RMB', 'Boost', 'Ram through a ship or dodge incoming fire. Recharges in three seconds.'],
	['LB', 'F', 'Burst', 'Land hits and cut shells with your chain to charge a blast around the tug.'],
	['☰', 'Esc', 'Pause', 'Review orders, change options or return to port.'],
] as const;

const hints = [
	'Follow the gold arrow to your target. When the channel opens, hold inside the green ring for one second.',
	'Run your hull or ball over gold scrap or green repairs. Each piece of scrap is worth 10 CR.',
	'Line the chain up with enemy fire to intercept it. Dodge the red mortar circles before they close.',
	'Keep hitting ships within three seconds to multiply your score up to tenfold. Hull damage breaks the streak.',
];

const wrap = function (index: number, length: number) { return (index + length) % length; };
const amount = function (cr: number) { return cr.toLocaleString('en-US') + ' CR'; };
const precise = function (ticks: number) {
	return clock(ticks / 100) + '.' + String(ticks % 100).padStart(2, '0');
};
const padded = function (index: number) { return String(index + 1).padStart(2, '0'); };
const fullscreen = function () {
	return Boolean(document.fullscreenElement);
};

export class Menu {
	private rows: Row[] = [];
	private focus = 0;
	private page = 0;
	private paint = 0;
	private previous: Screen = 'title';
	private readonly stack: { screen: Screen; focus: number }[] = [];
	constructor(private readonly panel: HTMLElement, private readonly game: Captain) {}

	private move(n: number, absolute = false) {
		const next = wrap(absolute ? n : this.focus + n, this.rows.length);
		if (next === this.focus || !this.rows[next]) return;
		this.focus = next;
		this.game.sound('select');
		this.draw();
	}

	leave() {
		const previous = this.stack.pop();
		this.game.open(previous?.screen ?? 'title');
		if (previous) {
			this.focus = previous.focus;
			this.draw();
		}
	}

	private visit(screen: Screen) {
		this.stack.push({ screen: this.game.screen, focus: this.focus });
		this.game.open(screen);
	}

	private choose(delta: number) {
		const g = this.game;
		if (g.screen === 'port' && g.mission < campaignSize) {
			const next = g.mission + delta;
			if (next < 0 || next >= campaignSize || next > progress(g.career)) {
				g.sound('deny');
				if (next > progress(g.career)) g.toast('Finish the previous contract first');
				return;
			}
			g.mission = next;
		} else if (g.screen === 'book') this.page = 1 - this.page;
		else return;
		g.sound('select');
		this.draw();
	}

	command(c: Command) {
		const g = this.game;
		if (c === 'cancel') return g.back();
		if (c === 'start' && g.screen === 'pause') return g.back();
		if (c === 'start' && g.screen === 'port') return this.visit('options');
		if (c === 'yard' && g.screen === 'port') return this.visit('yard');
		if (c === 'book' && (g.screen === 'port' || g.screen === 'pause' || g.screen === 'title')) return this.visit('book');
		if (c === 'up' || c === 'down') return this.move(c === 'up' ? -1 : 1);
		const row = this.rows[this.focus];
		if (c === 'accept' || c === 'start') return row?.run();
		if (c === 'left' || c === 'right') {
			const d = c === 'left' ? -1 : 1;
			if (row?.adjust) return row.adjust(d);
			this.choose(d);
		}
		if (c === 'prev' || c === 'next') this.choose(c === 'prev' ? -1 : 1);
	}

	private title() {
		const g = this.game;
		const p = g.career;
		const cleared = progress(p);
		this.rows.push(
			{ label: cleared === campaignSize ? 'Contract log' : cleared ? 'Continue' : 'Campaign',
				run: () => { g.mission = Math.min(cleared, campaignSize - 1); g.open('port'); } },
			{ label: 'The Long Haul', run: () => g.open('haul') },
			{ label: 'Endless', run: () => { g.mission = campaignSize; g.open('port'); } },
			{ label: 'How to play', run: () => this.visit('book') },
			{ label: 'Options', run: () => this.visit('options') },
		);
		if (cleared === campaignSize) this.rows.push({ label: 'Epilogue', run: () => g.open('ending') });
		return html`<img class="mark" alt="Chainwake" src="./mark.svg" draggable="false">`;
	}

	private difficulty(): Row {
		const g = this.game;
		const p = g.career;
		const cycle = (d: number) => {
			p.difficulty = ranks[wrap(ranks.indexOf(p.difficulty) + d, 3)] ?? 'skipper';
			g.sound('select');
			g.save();
			this.draw();
		};
		return {
			label: 'Difficulty', value: p.difficulty, run: () => cycle(1), adjust: cycle,
			info: p.difficulty === 'deckhand' ? 'Gentler fire and lighter hits.' : p.difficulty === 'admiral' ? 'Faster shells and heavier hits.' : 'Standard enemy fire and damage.',
		};
	}

	private haul() {
		const g = this.game;
		const { haul, haulBest, difficulty } = g.career;
		const level = haul?.difficulty ?? difficulty;
		const best = haulBest[ranks.indexOf(level)] ?? 0;
		this.rows.push({
			label: haul ? 'Continue voyage' : 'Sign on',
			run: () => {
				const run = g.career.haul ?? startRun(level);
				g.career.haul = run;
				g.mission = 13 + run.leg;
				g.save();
				g.open('port');
			},
		});
		if (haul) this.rows.push({ label: 'Abandon voyage', run: () => this.visit('abandon') });
		else this.rows.push(this.difficulty());
		return html`<div class="eyebrow">Endurance&ensp; /&ensp; ${level}</div><h1>The Long Haul</h1>
			<p>One tug. Eighteen legs. Every new voyage has a different route. Start with a stock tug and spend salvage on repairs or refits between jobs.</p>
			<p>Damage carries over. A failed job ends the voyage. Each port saves your place. Your campaign stays separate.</p>
			${haul ? html`<div class="job">Leg ${haul.leg + 1} / ${legs} <b>Hull ${haul.hp} / ${maxHull(haul)}</b></div>` : nothing}
			<div class="job">${level} record<b>${best.toLocaleString('en-US')} pts</b></div>`;
	}

	private passage() {
		const g = this.game;
		const run = g.career.haul;
		if (!run) throw new Error('Missing voyage');
		const contract = haulContract(run.seed, run.leg);
		const restore = Math.min(30, maxHull(run) - run.hp);
		const price = restore * 2;
		this.rows.push(
			{ label: 'Launch', run: () => g.open('battle'), info: 'Hull damage carries over. A failed job ends this voyage.' },
			{ label: 'Shipyard', run: () => this.visit('yard'), info: 'Upgrades last for this voyage.' },
			{ label: 'Repair', value: restore ? amount(price) : 'Full', info: restore ? 'Patch ' + restore + ' hull at 2 CR per point.' : 'Hull intact.',
				run: () => {
					if (!restore || run.cash < price) {
						g.sound('deny');
						if (restore) g.toast('Need another ' + amount(price - run.cash));
						return;
					}
					run.cash -= price;
					run.hp += restore;
					g.save();
					g.sound('buy');
					this.draw();
				} },
		);
		return html`<div class="eyebrow">${regions[Math.floor(run.leg / 6)]} / Leg ${padded(run.leg)} of 18</div>
			<h1>${contract.name}</h1>
			<p>${contract.brief}</p>
			<div class="job"><strong>${contract.objective}</strong><b>${amount(haulPay(run.leg))}</b></div>
			<div class="job">Hull ${run.hp} / ${maxHull(run)}<b>${run.score.toLocaleString('en-US')} pts</b></div>`;
	}

	private port() {
		const g = this.game;
		const p = g.career;
		const i = g.mission;
		if (i > campaignSize) return this.passage();
		const contract = contracts[i];
		const entry = p.log[i];
		if (!contract) throw new Error('No contract selected');
		const reward = pay(i) + (entry?.medals ? 0 : 100);
		this.rows.push(
			{ label: 'Launch', run: () => g.open('battle'), info: entry?.medals ?
				'Best   ' + precise(entry.best) + '   /   ' + entry.score + ' pts   /   ' + ranks[entry.rank] :
				'Tap to strike twice. Hold to charge the return.' },
			{ label: 'Shipyard', run: () => this.visit('yard'), info: 'Upgrade your tug, change the ball or apply new paint.' },
			this.difficulty(),
		);
		return html`
			<div class="eyebrow">${entry ? regions[Math.floor(i / 4)] + '   /   Contract ' + padded(i) : 'Endless survival'}</div>
			${entry ? html`<div class="route">
				<button @click=${() => this.choose(-1)}>‹</button>
				${p.log.map((row, k) => html`<button class=${k === i ? 'current' : row.medals ? 'done' : ''} ?disabled=${k > progress(p)}
					@click=${() => this.choose(k - i)}>${k + 1}</button>`)}
				<button @click=${() => this.choose(1)}>›</button>
			</div>` : nothing}
			<h1>${contract.name}</h1>
			<p>${contract.brief}</p>
			<div class="job"><strong>${contract.objective}</strong>
				<b>${entry ? amount(reward) : 'Best  ' + (p.records[ranks.indexOf(p.difficulty)] ?? 0)}</b></div>
			${entry ? medals(entry.medals, contract.par) : nothing}
		`;
	}

	private yard() {
		const g = this.game;
		const run = g.mission > campaignSize ? g.career.haul : null;
		const p = run ?? g.career;
		const purchase = (price: number, apply: Action) => {
			if (p.cash < price) {
				g.sound('deny');
				g.toast('Need another ' + amount(price - p.cash));
				return;
			}
			p.cash -= price;
			apply();
			g.sound(price ? 'buy' : 'confirm');
			g.save();
			this.draw();
		};
		const systems = { armor: '+20 maximum hull', winch: '+15% strike damage', engine: '+10% top speed' };
		for (const key of ['armor', 'winch', 'engine'] as const) {
			const cost = costs[p[key]];
			this.rows.push({
				label: key + '   ' + '◆'.repeat(p[key]) + '◇'.repeat(3 - p[key]),
				value: cost ? amount(cost) : 'Max',
				info: cost ? systems[key] + ' per level.' : 'Fully upgraded.',
				run: () => {
					if (!cost) return g.sound('deny');
					purchase(cost, () => {
						p[key]++;
						if (run && key === 'armor') run.hp += 20;
					});
				},
			});
		}
		const stats = {
			iron: 'Full impact. Standard reach and return speed.',
			shock: 'Splash damage to nearby ships. 85% impact.',
			razor: 'Longer reach and 40% faster return. 75% impact.',
		};
		for (const head of heads) {
			const price = head === 'iron' || p[head] ? 0 : 320;
			this.rows.push({
				label: head + ' ball', value: price ? amount(price) : p.head === head ? 'Fitted' : 'Fit',
				info: stats[head], run: () => purchase(price, () => {
					if (head !== 'iron') p[head] = true;
					p.head = head;
				}),
			});
		}
		const cycle = (d: number) => {
			this.paint = wrap(this.paint + d, paints.length);
			g.sound('select');
			this.draw();
		};
		const paint = paints[this.paint];
		if (paint) {
			const locked = paint.marks > marks(g.career);
			this.rows.push({
				label: 'Paint', value: paint.name, adjust: cycle,
				info: locked ? 'Earn ' + paint.marks + ' medals to unlock.' : g.career.paint === this.paint ? 'Current paint. Browse with left and right.' : 'Confirm to apply this paint.',
				run: () => {
					if (locked) { g.sound('deny'); return; }
					if (g.career.paint === this.paint) return cycle(1);
					purchase(0, () => { g.career.paint = this.paint; });
				},
			});
		}
		return html`<div class="eyebrow">Salvage &amp; refit</div><h1>Shipyard</h1>`;
	}

	private book() {
		this.rows.push({ label: this.page ? 'Controls' : 'Field notes', run: () => this.choose(1) });
		return html`<div class="eyebrow">Pilot book&ensp;0${this.page + 1} / 02</div><h1>${this.page ? 'Field notes' : 'Controls'}</h1>
		<div class="guide">${this.page ? hints.map((text, i) => html`<div><b>0${i + 1}</b><p>${text}</p></div>`) :
			tutorial.map(([pad, keyboard, title, text]) => html`<div>
				<aside>${glyph(pad, keyboard)}<span class="finger">${pad === 'LS' ? 'Left pad' : pad === 'RS' ? 'Drag cast' : pad === '☰' ? 'Ⅱ' : title}</span></aside>
				<p><strong>${title}</strong>&ensp;${text}</p></div>`)}</div>`;
	}

	private options() {
		const g = this.game;
		const p = g.career;
		for (const key of ['music', 'effects'] as const) {
			const cycle = (d: number) => {
				p[key] = Math.min(10, Math.max(0, p[key] + d));
				g.save(); g.sound('select'); this.draw();
			};
			this.rows.push({ label: key, value: p[key] * 10 + '%', run: () => cycle(p[key] === 10 ? -10 : 1), adjust: cycle });
		}
		const toggle = () => { p.rumble = !p.rumble; g.save(); g.sound('select'); this.draw(); };
		this.rows.push({ label: 'Vibration', value: p.rumble ? 'On' : 'Off', run: toggle, adjust: toggle });
		if (document.fullscreenEnabled) this.rows.push({
			label: 'Fullscreen', value: fullscreen() ? 'On' : 'Off',
			run: () => {
				void (fullscreen() ? document.exitFullscreen() : document.documentElement.requestFullscreen())
					.catch(() => g.toast('Fullscreen needs a click or key press in this browser'));
			},
		});
		this.rows.push({ label: 'Done', run: g.back });
		return html`<div class="eyebrow">Ship’s systems</div><h1>Options</h1>`;
	}

	private result() {
		const { battle: b, result, career: p, mission: i } = this.game;
		if (!b || !result) return nothing;
		const won = b.result === 'won';
		const endless = i === campaignSize;
		const g = this.game;
		const run = result.voyage;
		if (run) {
			const done = !won || result.ending;
			this.rows.push({ label: done ? 'Return to title' : 'Next port', run: () => {
				if (done) return g.open('title');
				g.mission = 13 + run.leg;
				g.open('port');
			} });
			return html`<div class="eyebrow">The Long Haul / ${run.difficulty}</div>
				<h1>${result.ending ? 'Safe harbor' : won ? 'Leg clear' : 'Voyage lost'}</h1>
				<p>${result.ending ? 'Eighteen ports behind you. Your crew will tell this story for the rest of their lives.' :
					won ? 'Your crew is ready to refit.' : b.reason + '. Your next voyage begins with a fresh tug.'}</p>
				<div class="ledger">
					<div>Legs complete<b>${run.leg} / ${legs}</b></div>
					<div>Hull remaining<b>${run.hp} / ${maxHull(run)}</b></div>
					<div>${result.record ? 'New best' : 'Voyage score'}<b>${run.score.toLocaleString('en-US')}</b></div>
					${done ? nothing : html`<div>Salvage + contract<b>+ ${amount(result.fee + result.salvage)}</b></div>`}
				</div>`;
		}
		const last = i === campaignSize - 1;
		if (won) this.rows.push({ label: last ? 'Homecoming' : 'Next contract', run: () => {
			if (last) return g.open('ending');
			g.mission++;
			g.open('port');
		} });
		this.rows.push({ label: 'Retry', run: () => g.open('battle') },
			{ label: 'Return to port', run: () => g.open('port') });
		return html`
			<div class="eyebrow">${contracts[i]?.name}&ensp; /&ensp; ${p.difficulty}</div>
			<h1>${endless ? 'Wave ' + b.wave : won ? 'Contract clear' : b.reason}</h1>
			<div class="ledger">
				<div>Time at sea<b>${precise(hundredths(b.time))}</b></div>
				<div>Ships sunk<b>${b.kills}</b></div>
				<div>Hull remaining<b>${Math.floor(100 * b.ship.hp / b.ship.maxHp)}%</b></div>
				<div>${result.record ? 'New best' : 'Score'}<b>${b.score.toLocaleString('en-US')}</b></div>
				<div>Salvage${won ? ' + contract' : ''}<b>+ ${amount(result.fee + result.salvage)}</b></div>
			</div>
			${won ? medals(result.medals, contracts[i]?.par ?? 0) : nothing}
			${result.paint ? html`<strong>New paint&ensp;${result.paint}</strong>` : nothing}
			${!won && !endless ? html`<p>Try a new fit in the shipyard or change difficulty in port.</p>` : nothing}`;
	}

	private content() {
		const g = this.game;
		const open = g.open;
		switch (g.screen) {
			case 'title': return this.title();
			case 'reload':
				this.rows.push({ label: 'Load latest save', run: () => location.reload() });
				return html`<h1>Newer log found</h1><p>Another tab saved progress. Reload to continue with that save. Any unsaved play in this tab will be lost.</p>`;
			case 'port': return this.port();
			case 'haul': return this.haul();
			case 'abandon':
				this.rows.push({ label: 'Cancel', run: g.back },
					{ label: 'Abandon voyage', run: () => { g.career.haul = null; g.save(); g.open('haul'); } });
				return html`<h1>Abandon ship?</h1><p>Your tug, refits and current Long Haul progress will be lost. You keep your records.</p>`;
			case 'yard': return this.yard();
			case 'book': return this.book();
			case 'options': return this.options();
			case 'result': return this.result();
			case 'pause':
				this.rows.push(
					{ label: 'Resume', run: g.back },
					...(g.mission > campaignSize ? [] : [{ label: 'Restart', run: () => this.visit('restart') }]),
					{ label: 'How to play', run: () => this.visit('book') },
					{ label: 'Options', run: () => this.visit('options') },
					{ label: g.mission > campaignSize ? 'Forfeit voyage' : 'Return to port', run: () => this.visit('retreat') },
				);
				return html`<div class="eyebrow">${g.battle?.chart.name}</div><h1>Paused</h1><p>${g.battle?.objective}</p>`;
			case 'restart':
			case 'retreat': {
				if (g.mission > campaignSize) {
					this.rows.push({ label: 'Cancel', run: g.back },
						{ label: 'Forfeit voyage', run: () => { g.career.haul = null; g.save(); open('title'); } });
					return html`<h1>Forfeit voyage?</h1><p>This ends the entire voyage. You keep your previous records.</p>`;
				}
				const retry = g.screen === 'restart';
				this.rows.push({ label: 'Cancel', run: g.back },
					{ label: retry ? 'Restart' : 'Leave', run: () => open(retry ? 'battle' : 'port') });
				return html`<h1>${retry ? 'Restart?' : 'Leave battle?'}</h1><p>Salvage from this sortie will be lost.</p>`;
			}
			case 'ending':
				this.rows.push({ label: 'Return to title', run: () => open('title') });
				return html`<div class="eyebrow">The Narrows&ensp;/&ensp;Dusk</div><h1>Harbor lights</h1>
				<p>For the first time in nine years the lock opens without a toll. The flour boat goes first. Behind her come the trawlers, the mail and a hundred boats too small to carry a flag.</p>
				<p>At the quay, someone hands you a warm loaf. The next tide is all yours.</p>
				<strong>12 contracts&ensp; /&ensp; ${marks(g.career)} of 36 medals</strong>`;
			case 'battle': return nothing;
		}
	}

	private option(row: Row, i: number) {
		const arrow = (d: number) => html`<button class="adjust" @click=${() => { this.focus = i; row.adjust?.(d); }}>${d < 0 ? '‹' : '›'}</button>`;
		return html`<div class=${this.focus === i ? 'option focus' : 'option'} @pointermove=${(e: PointerEvent) => {
			if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.move(i, true);
		}}>
			<button class="label" @click=${() => { this.focus = i; row.run(); }}>
				<span>${row.label}</span>${row.value && !row.adjust ? html`<b>${row.value}</b>` : nothing}
			</button>
			${row.adjust ? html`${arrow(-1)}<button class="value" @click=${row.run}>${row.value}</button>${arrow(1)}` : nothing}
		</div>`;
	}

	draw() {
		const g = this.game;
		const screen = g.screen;
		if (screen !== this.previous) {
			this.previous = screen;
			this.focus = 0;
			this.page = 0;
			this.paint = g.career.paint;
			if (['title', 'port', 'battle', 'result', 'pause', 'haul'].includes(screen)) this.stack.length = 0;
			this.panel.getAnimations().forEach(a => a.cancel());
			this.panel.animate([{ opacity: .25, transform: 'translateX(-1%)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 170 });
		}
		this.rows = [];
		if (screen === 'battle') { render(nothing, this.panel); return; }
		const content: TemplateResult | typeof nothing = this.content();
		const info = this.rows[this.focus]?.info;
		const back = !['title', 'ending', 'reload'].includes(screen);
		const p = g.career;
		const run = g.mission > campaignSize ? p.haul : null;
		render(html`
			${screen === 'port' || screen === 'yard' ? html`<div class="balance"><span>◆&ensp;${marks(p)} / 36</span>&ensp; ${amount(run?.cash ?? p.cash)}</div>` : nothing}
			<section>
				${content}
				<nav>${this.rows.map((row, i) => this.option(row, i))}</nav>
				${screen === 'yard' || screen === 'port' ? html`<p class="info">${info}</p>` : nothing}
			</section>
			<footer>
				${back ? html`<button @click=${g.back}>${glyph('B', 'Esc')}${screen === 'port' ? 'Title' : 'Back'}</button>` : nothing}
				<span class="confirm">${glyph('A', 'Enter')}Select</span>
				${screen === 'port' ? html`
					${g.mission < campaignSize ? html`<span class="confirm">${glyph('LB RB', 'Q E')}Contract</span>` : nothing}
					<button @click=${() => this.visit('book')}>${glyph('Y', 'Y')}How to play</button>
					<button @click=${() => this.visit('options')}>${glyph('☰', 'P')}Options</button>
				` : nothing}
				${screen === 'title' ? html`<span class="confirm">${glyph('↕', '↑ ↓')}Navigate</span>` : nothing}
			</footer>
		`, this.panel);
	}
}
