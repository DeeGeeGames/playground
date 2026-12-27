import { createAudio } from './audio';
import { Battle, names, type Outfit, type Stage } from './combat';
import { Art } from './art';
import { Input, type Command } from './input';
import { createSaveSlot } from '../../../shared/save-slot';

export type Page = 'title' | 'guide' | 'settings' | 'forge' | 'cloth' | 'armor' | 'ready' | 'battle' | 'pause' | 'cleared' | 'win';
export type Icon = 'sword' | 'book' | 'gear' | 'back' | 'play' | 'sound' | 'mute' | 'full' | 'music' | 'shield' | 'heart' | 'coat' | 'crown' | 'pause' | 'moon' | 'left' | 'right';
export interface Choice {
	icon: Icon;
	title: string;
	info?: string;
	color?: string;
	run: (direction: number) => void;
}
const storageKey = 'moonforge.v1';
const defaults = { music: 7, effects: 8, muted: false, trained: false, wins: 0, eclipseWins: 0 };
const validNumber = function(n: unknown, fallback: number, max = 99999) {
	return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
};
const load = function(storage: ReturnType<typeof createSaveSlot>) {
	const record = { ...defaults };
	let snapshot: string | null;
	try { snapshot = storage.read(); }
	catch { return { record, warning: 'Save unavailable · Session only' }; }
	if (snapshot === null) return { record, warning: '' };
	try {
		const data: unknown = JSON.parse(snapshot);
		if (data && typeof data === 'object') {
			record.music = validNumber('music' in data && data.music, defaults.music, 10);
			record.effects = validNumber('effects' in data && data.effects, defaults.effects, 10);
			record.muted = 'muted' in data && data.muted === true;
			record.trained = 'trained' in data && data.trained === true;
			record.wins = validNumber('wins' in data && data.wins, 0);
			record.eclipseWins = validNumber('eclipseWins' in data && data.eclipseWins, 0);
			if ('wins' in data && data.wins === record.wins &&
				(!('trained' in data) || data.trained === record.trained) &&
				(!('eclipseWins' in data) || data.eclipseWins === record.eclipseWins)) return { record, warning: '' };
		}
	} catch { /* Keep the original record untouched. */ }
	storage.protect();
	return { record, warning: 'Damaged save kept · Session only' };
};

export class Game {
	page: Page = 'title';
	selection = 0;
	age = 0;
	time = 0;
	battle: Battle | undefined;
	outfit: Outfit = { cloth: 'red', armor: 'silver' };
	eclipse = false;
	lives = 0;
	parries = 0;
	kills = 0;
	private readonly storage = createSaveSlot(storageKey);
	private readonly profile = load(this.storage);
	readonly record = this.profile.record;
	saveWarning = this.profile.warning;
	message = '';
	readonly audio = createAudio();
	readonly input: Input;
	private returnTo: Page = 'title';
	private restored = 0;
	private retry: Stage = 'woods';
	private toast = 0;
	private readonly art: Art;

	constructor(canvas: HTMLCanvasElement) {
		this.art = new Art(canvas);
		this.input = new Input(this.command.bind(this), this.audio.unlock, () => {
			if (this.page === 'battle' && !this.battle?.dead && !this.battle?.clear) this.pause();
		}, () => this.page === 'battle');
		this.volume();
	}

	private save() {
		if (this.profile.warning) return;
		this.saveWarning = this.storage.write(JSON.stringify(this.record)) ? '' :
			this.storage.changed ? 'Save changed · Reload to sync' : 'Save unavailable · Session only';
	}

	private tell(message: string) {
		this.message = message;
		this.toast = 3;
	}

	private volume() {
		const { music, effects, muted } = this.record;
		this.audio.volume(muted ? 0 : music / 10, muted ? 0 : effects / 10);
	}

	mute() {
		this.record.muted = !this.record.muted;
		this.volume();
		this.save();
		this.audio.sound('confirm');
	}

	full() {
		if (!document.fullscreenEnabled) return this.tell('Fullscreen is unavailable in this browser');
		const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
		void change.catch(() => this.tell('Click Fullscreen or press F to enter'));
	}

	private open(page: Page, focus = 0) {
		this.input.clear();
		this.page = page;
		this.age = 0;
		this.selection = focus;
		if (page === 'title') {
			this.battle = undefined;
			this.audio.pause(false);
			this.audio.scene('title');
		}
	}

	private submenu(page: 'guide' | 'settings') {
		this.returnTo = this.page;
		this.restored = this.selection;
		this.open(page);
	}

	private start(eclipse: boolean) {
		this.eclipse = eclipse;
		this.lives = this.parries = this.kills = 0;
		this.retry = 'woods';
		this.outfit = { armor: 'silver', cloth: 'red' };
		this.forge();
	}

	private forge() {
		this.battle = undefined;
		this.lives++;
		this.open('forge');
		this.art.reset();
		this.audio.scene('forge');
		this.audio.sound('machine');
	}

	private fight(stage: Stage, hearts?: number) {
		this.battle = new Battle(stage, this.outfit, this.eclipse, hearts);
		this.open('battle');
		this.art.reset();
		this.audio.scene(stage);
		if (stage !== 'training') this.retry = stage;
	}

	pause() {
		if (this.page !== 'battle' || this.battle?.dead || this.battle?.clear) return;
		this.audio.pause(true);
		this.open('pause');
	}

	private resume() {
		this.audio.pause(false);
		this.open('battle');
	}

	private back() {
		switch (this.page) {
			case 'guide': case 'settings': this.open(this.returnTo, this.restored); break;
			case 'pause': this.resume(); break;
			case 'ready': this.open('armor', this.outfit.armor === 'gold' ? 1 : 0); break;
			case 'armor': this.open('cloth', this.outfit.cloth === 'teal' ? 1 : 0); break;
			case 'cloth': case 'win': this.open('title'); break;
			default: return;
		}
		this.audio.sound('back');
	}

	get nextStage() {
		if (this.battle?.stage === 'training') return this.retry;
		return this.battle?.stage === 'woods' ? 'bridge' : 'castle';
	}

	get choices(): Choice[] {
		const back: Choice = { icon: 'back', title: 'Back', run: () => this.back() };
		const home: Choice = { icon: 'moon', title: 'Main menu', run: () => this.open('title') };
		const settings: Choice = { icon: 'gear', title: 'Settings', run: () => this.submenu('settings') };
		const guide: Choice = { icon: 'book', title: 'How to play', run: () => this.submenu('guide') };
		const eclipse: Choice = { icon: 'moon', title: 'Eclipse mode', run: () => this.start(true) };
		const play: Choice = { icon: 'sword', title: 'Start journey', run: () => this.start(false) };
		const training: Choice = { icon: 'sword', title: 'Train in the yard', run: () => this.fight('training') };
		const sound = (name: 'music' | 'effects'): Choice => ({
			icon: name === 'music' ? 'music' : 'sound', title: name === 'music' ? 'Music' : 'Effects',
			info: String(this.record[name] * 10) + '%',
			run: delta => {
				this.record[name] = (this.record[name] + delta + 11) % 11;
				this.record.muted = false;
				this.volume();
				this.save();
				this.audio.sound('move');
			},
		});
		const clothes = (cloth: Outfit['cloth']) => {
			this.outfit = { ...this.outfit, cloth };
			this.audio.sound('cloth');
			this.open('armor', this.outfit.armor === 'gold' ? 1 : 0);
		};
		const armor = (armor: Outfit['armor']) => {
			this.outfit = { ...this.outfit, armor };
			this.audio.sound('armor');
			this.open('ready');
		};
		switch (this.page) {
			case 'title': return this.record.wins ? [play, eclipse, guide, settings] : [play, guide, settings];
			case 'guide': return [back];
			case 'settings': return [
				sound('music'), sound('effects'),
				{ icon: this.record.muted ? 'mute' : 'sound', title: this.record.muted ? 'Unmute' : 'Mute all', run: () => this.mute() },
				{ icon: 'full', title: document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen', run: () => this.full() }, back,
			];
			case 'cloth': return [
				{ icon: 'coat', title: 'Ember tunic', color: '#fa3b56', info: 'Stronger third strike', run: () => clothes('red') },
				{ icon: 'coat', title: 'Tide tunic', color: '#23e3d7', info: 'Longer parry window', run: () => clothes('teal') }, back,
			];
			case 'armor': return [
				{ icon: 'shield', title: 'Silver plate', color: '#cddeff', info: '7 hearts · Heavy blade', run: () => armor('silver') },
				{ icon: 'shield', title: 'Sunsteel', color: '#ffbd32', info: '5 hearts · Faster strikes and steps', run: () => armor('gold') }, back,
			];
			case 'ready': return this.record.trained ? [
				{ icon: 'play', title: names[this.retry], run: () => this.fight(this.retry) }, training, back,
			] : [training, back];
			case 'pause': return [{ icon: 'play', title: 'Resume', run: () => this.resume() }, guide, settings, home];
			case 'cleared': return [{ icon: 'play', title: names[this.nextStage], run: () => {
				this.audio.sound('heal');
				this.fight(this.nextStage, (this.battle?.hp ?? 7) + 3);
			} }, home];
			case 'win': return [eclipse, play, home];
			default: return [];
		}
	}

	focus(index: number) {
		if (this.selection === index) return;
		this.selection = index;
		this.audio.sound('move');
	}

	pick(index: number, direction = 1) {
		const choice = this.choices[index];
		if (!choice) return;
		this.selection = index;
		if (choice.icon !== 'back' && !choice.info) this.audio.sound('confirm');
		choice.run(direction);
	}

	private command(action: Command) {
		if (action === 'full') return this.full();
		if (this.page === 'battle') {
			if (action === 'pause' || (action === 'back' && this.input.device !== 'pad')) this.pause();
			return;
		}
		if (action === 'pause' && this.page === 'pause') return this.resume();
		if (action === 'back') return this.back();
		const count = this.choices.length;
		if (!count) return;
		if (action === 'accept' || (action === 'attack' && this.input.device === 'keys')) this.pick(this.selection);
		const horizontal = action === 'left' || action === 'right';
		if (horizontal || action === 'up' || action === 'down') {
			const dir = action === 'left' || action === 'up' ? -1 : 1;
			if (horizontal && this.page === 'settings' && this.selection < 2) this.pick(this.selection, dir);
			else this.focus((this.selection + dir + count) % count);
		}
	}

	private finish(b: Battle) {
		if (b.stage === 'training') this.record.trained = true;
		else {
			this.kills += b.kills;
			this.parries += b.parries;
		}
		if (b.stage === 'castle') {
			this.record.wins++;
			if (this.eclipse) this.record.eclipseWins++;
			this.audio.scene('win');
			this.open('win');
		} else this.open('cleared');
		this.save();
	}

	step(dt: number) {
		this.time += dt;
		this.age += dt;
		if (this.toast > 0 && (this.toast -= dt) <= 0) this.message = '';
		if (this.page === 'forge') {
			if (this.age >= 1.48 && this.age - dt < 1.48) this.audio.sound('born');
			if (this.age > 2.55) this.open('cloth', this.outfit.cloth === 'red' ? 0 : 1);
		}
		const b = this.battle;
		if (this.page !== 'battle' || !b) return;
		const alive = !b.dead;
		b.step(dt, this.input.controls(b.x, b.stop > 0));
		for (const event of b.effects.splice(0)) {
			this.audio.sound(event.cue);
			this.art.add(event);
		}
		if (alive && b.dead) this.audio.scene('loss');
		if (b.dead > 2.25) this.forge();
		else if (b.clear > (b.stage === 'castle' ? 3.35 : .62)) this.finish(b);
	}

	get workshop() {
		return this.page === 'forge' || this.page === 'cloth' || this.page === 'armor' || this.page === 'ready';
	}

	draw(dt: number) {
		const { page, selection, battle } = this;
		const paused = battle && page !== 'battle';
		this.art.begin(this.time, paused ? 0 : dt, !this.workshop && !battle);
		if (this.workshop) {
			const cloth = page === 'forge' ? 'none' : page === 'cloth' ? selection === 2 ? 'none' : selection ? 'teal' : 'red' : this.outfit.cloth;
			const armor = page === 'armor' && selection !== 2 ? selection ? 'gold' : 'silver' : page === 'ready' ? this.outfit.armor : 'none';
			this.art.workshop(this.time, page === 'forge' ? this.age : 3, cloth, armor);
		} else if (battle) this.art.battle(battle);
	}
}
