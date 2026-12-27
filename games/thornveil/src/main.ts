import { html, render } from 'lit-html';
import { keyed } from 'lit-html/directives/keyed.js';
import { mountGame } from '../../../shared/lifecycle';
import { createSaveSlot } from '../../../shared/save-slot';
import { createAudio } from './audio';
import { listen, type Command, type Device } from './input';
import { at, begin, chapter, empty, key, outcome, perGrove, readBook, score, type Journey } from './journey';
import { burst, flourish, icon, sparks, type Icon } from './ornaments';
import { companions, groves } from './tales';
import { Weave } from './weave';

type Page = 'title' | 'rangers' | 'companions' | 'story' | 'journal' | 'practice' | 'memory' | 'gallery' | 'epilogue';
type Overlay = 'settings' | 'help' | 'pause' | 'restart' | 'credits' | 'slot' | 'note' | 'trail' | 'recover';
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const endings = ['Kindred spirits', 'First blush', 'True love'];
const heroes = [
	{ name: 'Rowan', role: 'The pathfinder', bio: 'You know the wood by its birdsong. You’ve never heard it this quiet.' },
	{ name: 'Mira', role: 'The huntress', bio: 'You guard the southern pass. This morning no bird answers your call.' },
];
const portrait = (index: number) => `./portrait${index}.webp`;
const roadArt = (index: number) => `./grove${index}.webp`;
const title = (text: string, eyebrow: string) => html`<small>${eyebrow}</small><h1>${text}</h1>`;
const round = (name: Icon, label: string, click: () => void) =>
	html`<button class="round" title=${label} @click=${click}>${icon(name)}</button>`;
const action = (label: string, click: () => void) =>
	html`<button class="action" @click=${click}>${label}</button>`;

class Thornveil {
	readonly root;
	readonly audio = createAudio();
	readonly book;
	readonly abort = new AbortController();
	readonly disconnect;
	page: Page = 'title';
	device: Device = 'pointer';
	layers: Overlay[] = [];
	hero = 0;
	route = 0;
	leaf = 0;
	ending = 0;
	board?: Weave;
	readonly storage = createSaveSlot(key);
	damaged = false;
	storageWarning = '';
	flash = '';

	constructor(root: HTMLElement) {
		this.root = root;
		let raw: string | null = null;
		let stored: unknown;
		try { raw = this.storage.read(); }
		catch { this.storageWarning = 'Local saves unavailable'; }
		if (raw !== null) {
			try { stored = JSON.parse(raw); }
			catch { this.damaged = true; }
		}
		this.book = readBook(stored);
		if (stored && typeof stored === 'object' && 'journeys' in stored && Array.isArray(stored.journeys)) {
			const journeys: readonly unknown[] = stored.journeys;
			this.damaged = journeys.some((entry, i) => entry !== null && !this.book.journeys[i]);
		} else if (raw !== null) this.damaged = true;
		if (this.damaged) this.storageWarning = 'Damaged save kept. Open Settings to restore saving.';
		this.route = this.book.last;
		this.volumes();
		this.paint(true);
		const { signal } = this.abort;
		root.addEventListener('pointerdown', () => {
			this.root.classList.replace(this.device, 'pointer');
			this.device = 'pointer';
		}, { signal, capture: true });
		root.addEventListener('click', event => {
			if (event.target instanceof Element && event.target.closest('button, a') && !event.target.closest('.tools')) {
				this.audio.play('accept');
			}
		}, { signal, capture: true });
		document.addEventListener('fullscreenchange', () => this.paint(), { signal });
		window.addEventListener('blur', () => {
			if (this.board) this.board.pointer = null;
		}, { signal });
		this.disconnect = listen((cmd, device) => this.command(cmd, device), this.audio.unlock);
	}

	dispose() {
		this.abort.abort();
		this.disconnect();
		this.audio.dispose();
		render(null, this.root);
	}

	get partner() { return at(companions, this.route); }
	get run() { return this.book.journeys[this.route] ?? begin(); }
	get grove() { return chapter(this.run.level); }
	get overlay() { return this.layers.at(-1); }
	get weaving() { return this.page === 'practice' || (this.page === 'story' && (this.run.stage === 'puzzle' || this.run.stage === 'cleared')); }

	save() {
		if (this.damaged) return;
		this.storageWarning = this.storage.write(JSON.stringify(this.book)) ? '' : this.storage.changed
			? 'Another tab changed this journey. Reload to sync.' : 'Local saves unavailable';
	}

	volumes() {
		const { muted, music, effects } = this.book;
		this.audio.volumes(muted ? 0 : music / 10, muted ? 0 : effects / 10);
	}

	mute() {
		this.book.muted = !this.book.muted;
		this.volumes();
		this.save();
		this.paint();
	}

	fullscreen() {
		const operation = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
		void operation.catch(() => {
			this.flash = 'Fullscreen unavailable in this window';
			this.paint();
		});
	}

	show(page: Page) {
		this.page = page;
		this.layers = [];
		this.flash = '';
		if (page === 'journal') this.leaf = Math.min(this.leaf, groves.length - 1);
		if (page === 'story' && this.weaving) {
			const { level, paths, assisted } = this.run;
			this.board = new Weave(level, paths, assisted, this.audio);
		}
		this.paint(true);
	}

	open(layer: Overlay) {
		if (this.board) this.board.pointer = null;
		this.layers.push(layer);
		this.paint(true);
	}

	back() {
		this.audio.play('back');
		if (this.overlay) {
			this.layers.pop();
			this.paint(true);
		} else if (this.page === 'story' || this.weaving) this.open('pause');
		else if (this.page === 'companions') this.show('rangers');
		else if (this.page === 'memory') this.show('journal');
		else if (this.page === 'epilogue') this.show('gallery');
		else if (this.page === 'gallery') {
			this.route = this.book.last;
			this.show('journal');
		}
		else if (this.page !== 'title') this.show('title');
	}

	travel(run: Journey) {
		this.book.journeys[this.route] = run;
		this.book.last = this.route;
		if (run.stage === 'ending') {
			const archive = at(this.book.endings, this.route);
			const index = outcome(score(this.partner, run.choices));
			if (!archive.includes(index)) archive.push(index);
		}
		this.save();
		this.show('story');
	}

	command(cmd: Command, device: Device) {
		this.root.classList.replace(this.device, device);
		this.device = device;
		const board = this.board;
		if (cmd === 'pause' || cmd === 'back') {
			if (cmd === 'back' && !this.overlay && this.weaving && board && !board.solved && board.selected >= 0) {
				board.selected = -1;
				this.paint();
			} else this.back();
			return;
		}
		if (this.weaving && !this.overlay && board && !board.solved) {
			board.pointer = null;
			const before = board.count;
			switch (cmd) {
				case 'confirm': board.confirm(); break;
				case 'up': board.move(0, -1); break;
				case 'down': board.move(0, 1); break;
				case 'left': board.move(-1, 0); break;
				case 'right': board.move(1, 0); break;
				case 'hint': board.hint(); break;
				case 'undo': board.undo(); break;
				case 'reset': board.reset(); break;
			}
			this.afterMove(board);
			if (board.count > before && !board.solved) this.spray(board.cursor);
			return;
		}
		if ((this.overlay === 'trail' || this.overlay === 'help' || this.overlay === 'credits' || this.overlay === 'note')
			&& (cmd === 'up' || cmd === 'down')) {
			this.root.querySelector('.veil')?.scrollBy(0, cmd === 'up' ? -100 : 100);
			return;
		}
		const items = this.buttons();
		const current = items.findIndex(el => el === document.activeElement);
		const active = items[current] ?? this.preferred(items);
		if (cmd === 'confirm') active?.click();
		else if (cmd === 'up' || cmd === 'left' || cmd === 'right' || cmd === 'down') {
			const delta = cmd === 'up' || cmd === 'left' ? -1 : 1;
			const volume = active?.dataset['volume'];
			if ((cmd === 'left' || cmd === 'right') && (volume === 'music' || volume === 'effects')) {
				this.adjust(volume, delta);
				return;
			}
			const next = items[(current + delta + items.length) % items.length];
			next?.focus();
			this.audio.play('focus');
		}
	}

	buttons() {
		const area = this.root.querySelector(this.overlay ? '.dialog' : '.stage');
		return Array.from(area?.querySelectorAll<HTMLElement>('button:enabled, a') ?? []);
	}

	preferred(items: HTMLElement[]) {
		return items.find(el => el.matches('.action')) ?? items[0];
	}

	pointer(event: PointerEvent) {
		const board = this.board;
		const grid = event.currentTarget;
		if (!board || board.solved || this.overlay || !event.isPrimary || !(grid instanceof HTMLElement)) return;
		const down = event.type === 'pointerdown';
		if (down && event.button === 0) {
			grid.setPointerCapture(event.pointerId);
			board.pointer = event.pointerId;
		}
		if (board.pointer !== event.pointerId) return;
		const { left, top, width, height } = grid.getBoundingClientRect();
		const { size } = board.board;
		const x = (event.clientX - left) / width * size;
		const y = (event.clientY - top) / height * size;
		const release = event.type === 'pointerup' || event.type === 'pointercancel';
		if (release) board.pointer = null;
		if (x < 0 || x >= size || y < 0 || y >= size || event.type === 'pointercancel') return;
		const cell = Math.floor(y) * size + Math.floor(x);
		if (!down && (board.selected < 0 || cell === board.cursor)) return;
		const before = board.count;
		board.draw(cell, down);
		this.afterMove(board);
		if (board.count > before && !board.solved) this.spray(cell);
	}

	spray(cell: number) {
		const el = this.root.querySelectorAll('.tile')[cell];
		if (el) burst(el, getComputedStyle(el).getPropertyValue('--tint'));
	}

	afterMove(board: Weave) {
		const { level, paths, assisted } = board;
		if (board.solved) {
			const road = at(at(groves, chapter(level)).paths, level % perGrove);
			this.audio.play(this.page === 'story' && road.whistle ? 'whistle' : 'solved');
			this.book.roads[level] = Math.max(at(this.book.roads, level), assisted ? 1 : 2);
			if (this.page === 'story') {
				// Keep the discovery on screen across reloads until the player follows the lead.
				this.book.journeys[this.route] = { ...this.run, stage: 'cleared', paths, assisted };
			}
			this.save();
			this.paint(true);
			for (const [a, b] of board.board.pairs) { this.spray(a); this.spray(b); }
		} else {
			if (this.page === 'story' && (this.run.paths !== paths || this.run.assisted !== assisted)) {
				this.book.journeys[this.route] = { ...this.run, paths, assisted };
				this.save();
			}
			this.paint();
		}
	}

	soundControls() {
		return html`<div class="corners">
			${round(this.book.muted ? 'mute' : 'sound', this.book.muted ? 'Sound on' : 'Mute', () => this.mute())}
			${document.fullscreenEnabled ? round(document.fullscreenElement ? 'small' : 'full', 'Fullscreen', () => this.fullscreen()) : null}
		</div>`;
	}

	titleScreen() {
		const saved = this.book.journeys[this.book.last];
		const partner = at(companions, this.book.last);
		return html`<div class="title-block">
			<img class="logo" alt="Thornveil" src="./title.webp" draggable="false">
			<nav class="main-menu">
				${saved ? html`<button class="action" @click=${() => {
					this.route = this.book.last;
					this.travel(saved);
				}}>${saved.stage === 'ending' ? 'Epilogue' : 'Continue'}<em>${partner.hero} &amp; ${partner.name}</em></button>` : null}
				<button class=${saved ? '' : 'action'} @click=${() => this.show('rangers')}>${saved ? 'Journeys' : 'Begin Journey'}</button>
				<button @click=${() => {
					this.route = this.book.last;
					this.leaf = this.grove;
					this.show('journal');
				}}>Journal</button>
				<button @click=${() => this.open('settings')}>Settings</button>
			</nav>
		</div>
		<a class="exit" href="../../">${icon('back')} Playground</a>
		${this.soundControls()}`;
	}

	selectScreen() {
		const ranger = this.page === 'rangers';
		return html`<div class="select">
			${title(ranger ? 'Choose your ranger' : 'Choose your companion', ranger ? 'A tale of Thornveil' : `A journey with ${at(heroes, this.hero).name}`)}
			<p>${ranger ? 'Each ranger meets two different companions.' : 'Each pair has its own story and three endings.'}</p>
			<div class="cast">${[0, 1].map(n => {
				const index = ranger ? n : this.hero * 2 + n;
				const person = ranger ? at(heroes, n) : at(companions, index);
				const saved = ranger ? null : this.book.journeys[index];
				return html`<button class="character" @click=${() => {
					if (ranger) {
						this.hero = n;
						this.show('companions');
					} else {
						this.route = index;
						if (saved) this.open('slot');
						else this.travel(begin());
					}
				}}>
					<img src=${portrait(ranger ? n : index + 2)} alt="">
					<div class="caption">
						<h2>${person.name}</h2>
						<small>${'role' in person ? person.role : person.title}</small>
						<p>${person.bio}</p>
						${saved ? html`<em>${saved.stage === 'ending' ? 'Complete' : `Grove ${roman[chapter(saved.level)]}`}</em>` : null}
					</div>
				</button>`;
			})}</div>
			<button class="link" @click=${() => this.back()}>${icon('back')} Back</button>
		</div>`;
	}

	header() {
		return html`<div class="pause">${round('pause', 'Menu', () => this.open('pause'))}</div>`;
	}

	introduction(index: number) {
		const previous = this.run.choices[index - 1];
		const lead = previous === undefined ? undefined : at(at(this.partner.dates, index - 1).choices, previous).nextIntro;
		const intro = at(groves, index).intro;
		return lead ? `${lead} ${intro}` : intro;
	}

	intro() {
		const grove = at(groves, this.grove);
		const start = this.run.level;
		const passed = this.book.roads.slice(start, start + perGrove).every(Boolean);
		return html`<div class="narrative">
			${title(grove.name, `Grove ${roman[this.grove]}`)}
			${flourish}
			<p>${this.introduction(this.grove)}</p>
			${action(grove.paths[0].objective, () => this.travel({ ...this.run, stage: 'puzzle' }))}
			${passed ? html`<button class="link" @click=${() => this.travel({
				...this.run, stage: 'date', level: start + perGrove - 1, paths: empty(start + perGrove - 1),
			})}>Take the mended road to your date ${icon('next')}</button>` : null}
		</div>${this.header()}`;
	}

	bond(points: number) {
		return html`<div class="bond">${Array.from({length: 6}, (_, i) =>
			html`<span class=${points >= (i+1)*2 ? 'filled' : points === i*2 + 1 ? 'half' : ''}>${icon('heart')}</span>`)}
		</div>`;
	}

	golden(grove: number) {
		return this.book.roads.slice(grove * perGrove, (grove + 1) * perGrove).every(rank => rank === 2);
	}

	noteLink(grove: number) {
		if (!this.golden(grove)) return null;
		return html`<button class="link letter" @click=${() => {
			this.leaf = grove;
			this.open('note');
		}}>${icon('book')} Read ${this.partner.name}’s note</button>`;
	}

	date(memory = false) {
		const i = memory ? this.leaf : this.grove;
		const partner = this.partner;
		const date = at(partner.dates, i);
		const choice = date.choices[this.run.choices[i] ?? -1];
		const points = score(partner, this.run.choices.slice(0, i+1));
		return html`<div class="story-art"><img src=${portrait(this.route + 2)} alt=""></div>
			<div class="dialogue">
				${title(partner.name, `${memory ? 'Memory' : 'Date'} ${roman[i]} · ${date.title}`)}
				${this.bond(points)}
				<p class="scene">${date.scene}</p>
				${memory || !choice ? html`<blockquote>“${date.line}”</blockquote>` : null}
				${choice ? html`
					<p class="said">${partner.hero} · “${choice.text}”</p>
					<blockquote>“${choice.reply}”</blockquote>
					${this.noteLink(i)}
					${action(memory ? 'Journal' : i === groves.length - 1 ? 'Epilogue' : at(groves, i + 1).name, () => {
						if (memory) this.back();
						else if (i === groves.length - 1) this.travel({ ...this.run, stage: 'ending' });
						else this.travel(begin(this.run.level + 1, this.run.choices));
					})}` : html`<div class="answers">${date.choices.map((answer, n) =>
					html`<button @click=${() => {
						this.travel({ ...this.run, stage: 'reply', choices: [...this.run.choices, n] });
						if (answer.hearts) {
							this.audio.play('heart');
							burst(this.root.querySelector('.bond'), '#ff8494');
						}
					}}>${answer.text}</button>`)}
				</div>`}
			</div>${memory ? null : this.header()}`;
	}

	epilogue() {
		const reading = this.page === 'epilogue';
		const index = reading ? this.ending : outcome(score(this.partner, this.run.choices));
		const src = index === 2 ? `./finale${this.route}.webp` : portrait(this.route + 2);
		return html`<div class="story-art"><img src=${src} alt=""></div>
			<div class="dialogue">
				${title(at(endings, index), `${this.partner.hero} & ${this.partner.name} · Epilogue`)}
				${flourish}
				<p>${at(this.partner.endings, index)}</p>
				<small class="fin">The End</small>
				${action(reading ? 'Memories' : 'Return to title', () => this.show(reading ? 'gallery' : 'title'))}
			</div>`;
	}

	puzzle(board: Weave) {
		const { level, solved, assisted } = board;
		const practice = this.page === 'practice';
		const grove = chapter(level);
		const item = at(groves, grove);
		const step = level % perGrove;
		const { objective, discovery } = at(item.paths, step);
		const next = item.paths[step + 1];
		const finale = grove === groves.length - 1 && !next;
		const lead = next?.objective ?? (finale ? 'Whistle back' : `Turn to ${this.partner.name}`);
		const guide = this.device === 'keys' ? 'Arrows to move · Enter to weave or release'
			: this.device === 'pad' ? 'Stick to move · A to weave or release' : 'Drag between matching flowers';
		const hints = this.device === 'keys' ? ['Z', 'R', 'H'] : this.device === 'pad' ? ['X', 'LB', 'Y'] : [];
		return html`<div class="puzzle ${solved && !practice ? 'discovery' : ''}">
			<div class="puzzle-copy">
				<div class="heading">
					${title(practice ? item.name : objective, `${practice ? 'Replay' : item.name} · Path ${step + 1} of ${perGrove}`)}
				</div>
				${flourish}
				<div class="progress">
					${solved ? html`
						${practice ? html`<h2>Path restored</h2>` : html`<p>${discovery}</p>`}
						<small>${assisted ? 'Silver bloom' : 'Golden bloom'}</small>`
						: html`<div class="flowers">${board.board.pairs.map((_, i) =>
							html`<img alt="" class=${board.connected(i) ? 'lit' : ''} src=${`./flower${i}.webp`}>`)}
						</div>
						<p>${board.count === board.board.pairs.length
							? `${board.vacant} empty ${board.vacant > 1 ? 'tiles' : 'tile'} left. Redraw a path to fill the gaps.`
							: html`${guide}. <span>Cover every open tile without crossing.${board.board.thorns.length ? ' Avoid thorns.' : ''}</span>`}</p>
						<small class="bloom">${assisted ? 'Silver · Hint used' : 'Gold without hints'}</small>`}
				</div>
				<div class="tools">
					${solved ? action(practice ? 'Journal' : lead, () => {
						if (practice) this.show('journal');
						else if (next) this.travel(begin(level + 1, this.run.choices));
						else {
							if (finale) this.audio.play('answer');
							this.travel({ ...this.run, stage: 'date' });
						}
					}) : html`
						<button ?disabled=${!board.history.length} @click=${() => { board.undo(); this.afterMove(board); }}>
							${icon('undo')} Undo ${hints[0]}</button>
						<button @click=${() => { board.reset(); this.afterMove(board); }}>${icon('reset')} Reset ${hints[1]}</button>
						<button @click=${() => { board.hint(); this.afterMove(board); }}>${icon('hint')} Hint ${hints[2]}</button>`}
				</div>
			</div>
			${board.view(this.device !== 'pointer' && !solved, event => this.pointer(event))}
		</div>${this.header()}`;
	}

	journal() {
		const item = at(groves, this.leaf);
		const first = this.leaf * perGrove;
		const cleared = this.book.roads[first + perGrove - 1];
		const known = this.book.roads[first];
		const page = (offset: number) => {
			this.leaf = (this.leaf + offset + groves.length) % groves.length;
			this.paint();
		};
		return html`<div class="journal">
			<div class="leaf">
				<div class="landscape" style=${known ? `background-image:url(${roadArt(this.leaf)})` : ''}>
					${title(item.name, `Grove ${roman[this.leaf]}`)}
				</div>
				<div class="leaf-body">
					<div class="row">
						${round('back', 'Previous grove', () => page(-1))}
						<h2>${cleared ? item.creature : 'Unwritten'}</h2>
						${round('next', 'Next grove', () => page(1))}
					</div>
					<p>${cleared ? item.lore : 'Mend all four paths in this grove to discover its guardian and record its story.'}</p>
					${known ? html`<button class="link" @click=${() => this.open('trail')}>${icon('book')} Read the journey</button>` : null}
					<small>Replay a path</small>
					<div class="medals">${this.book.roads.slice(first, first + perGrove).map((rank, n) =>
						html`<button class=${rank === 2 ? 'gold' : ''} ?disabled=${!rank} @click=${() => {
							this.board = new Weave(first + n, empty(first+n), false, this.audio);
							this.show('practice');
						}}>${roman[n]}</button>`)}</div>
					${this.golden(this.leaf) && this.run.choices[this.leaf] !== undefined
						? this.noteLink(this.leaf)
						: html`<em>Earn four gold blooms and finish the date to find a note.</em>`}
					${this.run.choices[this.leaf] !== undefined ? action(`Remember ${this.partner.name}`, () => this.show('memory')) : null}
				</div>
			</div>
			<div class="links">
				<button class="link" @click=${() => this.back()}>Back</button>
				<button class="link" @click=${() => this.open('help')}>How to play</button>
				<button class="link" @click=${() => this.show('gallery')}>Endings</button>
			</div>
		</div>`;
	}

	gallery() {
		const count = this.book.endings.flat().length;
		return html`<div class="album">
			${title('Memories', `${count} of 12 endings`)}
			${companions.map((partner, i) => html`<div class="pair">
				<img src=${portrait(i+2)} alt=""><h2>${partner.name}</h2>
				<div>${endings.map((label, n) => html`<button ?disabled=${!this.book.endings[i]?.includes(n)}
					@click=${() => { this.route = i; this.ending = n; this.show('epilogue'); }}>${label}</button>`)}</div>
			</div>`)}
			<button class="link" @click=${() => this.back()}>Back</button>
		</div>`;
	}

	adjust(channel: 'effects' | 'music', delta: number) {
		this.book[channel] = Math.max(0, Math.min(10, this.book[channel] + delta));
		this.book.muted = false;
		this.volumes();
		this.audio.play('note', this.book[channel]);
		this.save();
		this.paint();
	}

	options() {
		return html`<h1>Settings</h1>${flourish}
			${this.damaged ? html`<button class="link" @click=${() => this.open('recover')}>Restore saving…</button>` : null}
			${(['music', 'effects'] as const).map(channel => html`<div class="row">
				${round('back', `Lower ${channel}`, () => this.adjust(channel, -1))}
				<button class="volume" data-volume=${channel} @click=${() => this.adjust(channel, this.book[channel] === 10 ? -10 : 1)}>
					${channel} · ${this.book[channel] * 10}%
					<span style=${`--volume:${this.book[channel] * 10}%`}></span>
				</button>
				${round('next', `Raise ${channel}`, () => this.adjust(channel, 1))}
			</div>`)}
			<button class="link" @click=${() => this.mute()}>${this.book.muted ? 'Unmute all' : 'Mute all'}</button>
			${document.fullscreenEnabled ? html`<button class="link" @click=${() => this.fullscreen()}>
				${document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'}</button>` : null}
			<button class="link" @click=${() => this.open('credits')}>Credits</button>
			${action('Back', () => this.back())}`;
	}

	panel(layer: Overlay) {
		switch (layer) {
			case 'trail': {
				const grove = at(groves, this.leaf);
				return html`<h1>${grove.name}</h1>${flourish}
					<p><i>${this.introduction(this.leaf)}</i></p>
					${grove.paths.map(({ discovery }, i) => this.book.roads[this.leaf * perGrove + i] ? html`<p>${discovery}</p>` : null)}
					${action('Journal', () => this.back())}`;
			}
			case 'note': return html`<small>${at(groves, this.leaf).name} · Golden blooms</small>
				<img class="pressed" src=${`./flower${this.leaf}.webp`} alt="">
				<blockquote><i>${at(this.partner.keepsakes, this.leaf)}</i></blockquote>
				<h2>${this.partner.name}</h2>${flourish}${action('Fold the note', () => this.back())}`;
			case 'settings': return this.options();
			case 'credits': return html`<h1>Thornveil</h1>${flourish}
				<p>An original DeeGee Games adventure</p>
				<p>Illustrations created with OpenAI image generation. Original music performed by your browser.</p>
				<p>Cinzel by Natanael Gama<br>Lora by Cyreal</p>
				${action('Back', () => this.back())}`;
			case 'help': return html`<h1>Flower roads</h1>${flourish}
				<p>Join each pair of matching flowers. Travel up, down, left or right. Cover every open tile exactly once. Thorns block the way.</p>
				<p>Drag from a bloom or tap one tile at a time. Retrace to shorten a path, or start again at either flower.</p>
				<p>Use arrows or the left stick to move. Enter or A picks up and releases a thread. Esc or Start opens the menu.</p>
				<p>A hint weaves one thread for a silver bloom. Solve without hints for gold. Replay paths in the Journal to earn four gold blooms in a grove and a note from your companion. On dates, your answers shape the ending.</p>
				${action('Back', () => this.back())}`;
			case 'recover': return html`<h1>Restore saving?</h1>${flourish}
				<p>Replace the damaged book with the journeys and endings available in this session? Unreadable progress will be lost.</p>
				${action('Keep original', () => this.back())}
				<button class="link" @click=${() => {
					this.damaged = false;
					this.save();
					this.back();
				}}>Replace damaged book</button>`;
			case 'slot': return html`${title(this.partner.name, `Journey with ${this.partner.hero}`)}${flourish}
				<p>${at(groves, this.grove).name}</p>
				${action(this.run.stage === 'ending' ? 'Epilogue' : 'Continue', () => this.travel(this.run))}
				<button class="link" @click=${() => this.open('restart')}>Start again</button>
				<button class="link" @click=${() => this.back()}>Back</button>`;
			case 'restart': return html`<h1>Start again?</h1>${flourish}
				<p>Replace your journey with ${this.partner.name}? Your unlocked roads and endings will remain in the journal.</p>
				${action('Keep journey', () => this.back())}
				<button class="link" @click=${() => this.travel(begin())}>Replace journey</button>`;
			case 'pause': return html`<h1>Rest awhile</h1>${flourish}
				${this.page !== 'practice' ? html`<p>${this.partner.hero} &amp; ${this.partner.name}</p>
					${this.bond(score(this.partner, this.run.choices))}` : null}
				${action('Resume', () => this.back())}
				<button class="link" @click=${() => this.open('help')}>How to play</button>
				<button class="link" @click=${() => this.open('settings')}>Settings</button>
				<button class="link" @click=${() => this.show(this.page === 'practice' ? 'journal' : 'title')}>
					${this.page === 'practice' ? 'Journal' : 'Return to title'}</button>
				<em>${this.storageWarning || 'Progress saved on this device'}</em>`;
		}
	}

	screen() {
		if (this.weaving && this.board) return this.puzzle(this.board);
		switch (this.page) {
			case 'title': return this.titleScreen();
			case 'rangers':
			case 'companions': return this.selectScreen();
			case 'journal': return this.journal();
			case 'memory': return this.date(true);
			case 'gallery': return this.gallery();
			case 'epilogue': return this.epilogue();
			default:
				if (this.run.stage === 'intro') return this.intro();
				if (this.run.stage === 'ending') return this.epilogue();
				return this.date();
		}
	}

	paint(focus = false) {
		const { page, run, overlay, weaving } = this;
		const grove = weaving && this.board ? chapter(this.board.level) : this.grove;
		const story = page === 'story';
		const date = page === 'memory' || (story && (run.stage === 'date' || run.stage === 'reply'));
		const end = page === 'epilogue' || (story && run.stage === 'ending');
		const scene = weaving ? 'puzzle' : end ? 'ending' : date ? 'date' : page === 'title' ? 'title' : 'journey';
		this.audio.scene(scene, grove);
		const background = page === 'title' ? './cover.webp' : roadArt(page === 'journal' || page === 'memory' ? this.leaf
			: page === 'rangers' || page === 'companions' || page === 'gallery' ? 3 : grove);
		this.root.className = `${scene} ${story && run.stage === 'intro' ? 'intro' : ''} ${this.device}`;
		// Keep the live grid mounted while tracing a stroke, including pointer capture.
		const view = weaving ? 'board' + this.board?.level : page + (story ? run.stage : '');
		render(html`
			${keyed(background, html`<div class="vista" style=${`background-image:url(${background})`}></div>`)}
			<div class="shade"></div>
			<div class="motes">${sparks}</div>
			${keyed(view, html`<section class="stage" ?inert=${!!overlay}>${this.screen()}</section>`)}
			${overlay ? keyed(overlay, html`<div class="veil"><section class="dialog">${this.panel(overlay)}</section></div>`) : null}
			${this.storageWarning || this.flash ? html`<div class="warning">${this.flash || this.storageWarning}</div>` : null}
		`, this.root);
		if (focus && (!weaving || this.board?.solved || overlay)) {
			this.preferred(this.buttons())?.focus({ preventScroll: true });
		}
	}
}

void mountGame('game', async function (root) {
	const game = new Thornveil(root);
	return () => game.dispose();
});
