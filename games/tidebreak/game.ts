import { createAudio } from './audio';
import { duel, finish, neutral, ready, step, type Command, type Impact } from './fight';
import type { Navigation } from './input';
import { pilot } from './rival';
import { chapter, levels, model, ports, roster, story } from './roster';
import { openRecords, save } from './save';

export type Screen = 'title' | 'leave' | 'chapters' | 'brief' | 'setup' | 'options' | 'manual' | 'fight' | 'pause' | 'retire' | 'result' | 'ending' | 'credits';
type Mode = 'campaign' | 'versus' | 'survival' | 'training';
export interface Row {
	label: string;
	value?: string;
	change?: (by: number) => void;
	go?: () => void;
}
export const drills = ['Close in', 'Three-hit chain', 'Crack guard', 'Perfect parry', 'Signature move', 'Surge', 'Free spar'];
export const dummies = ['Stand', 'Block', 'Heavy', 'Fight'];
export const grades = ['', 'C', 'B', 'A', 'S'];
const cycle = function(n: number, by: number, length: number) { return (n + by + length) % length; };
const rivalId = function(previous: number) { return (previous + 1 + Math.floor(Math.random() * 5)) % 6; };

export class Game {
	readonly audio = createAudio();
	private readonly records = openRecords();
	readonly data = this.records.data;
	screen: Screen = 'title';
	mode: Mode = 'campaign';
	cursor = 0;
	stage = 0;
	left = 0;
	right = 2;
	local = false;
	streak = 0;
	round = 1;
	wins = 0;
	losses = 0;
	grade = 0;
	bestCombo = 0;
	parries = 0;
	rivalCombo = 0;
	rivalParries = 0;
	drill = 0;
	dummy = 0;
	success = 0;
	saved = this.records.readable;
	notice = '';
	duel = duel(0, 2);
	count = 0;
	outro = 0;
	winner = 0;
	revision = 0;
	impact: (event: Impact) => void = () => {};
	private ai = pilot(0);
	private previous: Screen = 'title';
	private fromPause = false;
	private startHealth = 0;
	private score = 0;

	constructor() {
		this.volume();
		this.audio.track('menu');
	}
	get percent() { return Math.floor(this.score * 50); }
	get training() { return this.mode === 'training'; }
	get lives() { return this.mode === 'survival' ? 1 : 2; }
	get record() { return this.data.best[this.data.level] ?? 0; }
	get medals() { return this.data.medals.slice(this.data.level * 6, this.data.level * 6 + 6); }
	get unlocked() {
		const open = this.medals.indexOf(0);
		return open === -1 ? 5 : open;
	}
	get won() { return this.wins >= this.lives; }
	get paused() { return this.screen === 'pause' || this.screen === 'retire' || this.fromPause; }

	private volume() { this.audio.mix(this.data.music / 10, this.data.effects / 10); }
	private store() { this.saved = this.records.readable && save(this.data); }
	show(screen: Screen, cursor = 0) {
		this.screen = screen;
		this.cursor = cursor;
		this.notice = '';
		this.revision++;
	}
	home() {
		this.fromPause = false;
		this.local = false;
		this.audio.track('menu');
		this.audio.pause(false);
		this.show('title');
	}
	pause(message = '') {
		if (this.screen !== 'fight') return;
		this.audio.pause(true);
		this.show('pause');
		this.notice = message;
	}
	private resume() {
		this.audio.pause(false);
		this.show('fight');
	}
	private reference(screen: 'manual' | 'options' | 'credits') {
		this.previous = this.screen;
		this.fromPause = this.screen === 'pause';
		this.show(screen);
	}
	back() {
		switch (this.screen) {
			case 'title': this.show('leave'); break;
			case 'fight': this.pause(); break;
			case 'pause': this.resume(); break;
			case 'retire': this.show('pause'); break;
			case 'options':
				if (this.fromPause) { this.fromPause = false; this.show('pause'); }
				else this.home();
				break;
			case 'manual': case 'credits':
				this.fromPause = false;
				if (this.previous === 'title') this.home();
				else this.show(this.previous);
				break;
			case 'brief': this.show('chapters', this.stage); break;
			case 'ending': this.show('credits'); this.previous = 'title'; break;
			case 'result':
				if (this.mode === 'campaign' && this.won && this.stage === 5) { this.audio.track('ending'); this.show('ending'); }
				else this.home();
				break;
			default: this.home();
		}
	}
	private select(mode: Mode) {
		this.mode = mode;
		this.local = false;
		this.left = 0;
		this.right = 2;
		this.stage = 0;
		this.streak = 0;
		this.drill = this.dummy = 0;
		if (mode === 'campaign') this.show('chapters', this.unlocked);
		else this.show('setup');
	}
	private brief(index: number) {
		this.stage = index;
		this.right = chapter(index).rival;
		this.audio.track('menu');
		this.show('brief');
	}
	private startRound(health = 0) {
		this.duel = duel(this.left, this.right);
		const { p, q } = this.duel;
		p.hp = p.trail = health || p.spec.hp;
		if (!this.local && !this.training && this.data.level === 0) {
			q.spec = { ...q.spec, power: q.spec.power * .73 };
		}
		const rank = this.mode === 'campaign' ? this.stage * .8 : this.mode === 'survival' ? this.streak * .85 : 2.5;
		this.ai = pilot(this.data.level === 0 ? rank * .34 : rank + (this.data.level === 2 ? 5 : 0));
		this.count = this.training ? 0 : 118;
		this.winner = this.outro = this.success = 0;
		if (this.training) {
			p.x = this.drill ? 260 : 210;
			q.x = 640 - p.x;
			if (this.drill >= 5) p.meter = 100;
		}
		this.audio.pause(false);
		this.audio.track(this.stage);
		if (this.count) this.audio.play('ready');
		this.show('fight');
	}
	private start(health = 0) {
		this.startHealth = health;
		this.round = 1;
		this.rivalCombo = this.rivalParries = 0;
		this.score = this.grade = this.wins = this.losses = this.bestCombo = this.parries = 0;
		this.startRound(health);
	}
	private survivalNext() {
		const { p } = this.duel;
		this.right = rivalId(this.right);
		this.stage = (this.stage + 1) % 6;
		this.start(Math.min(p.spec.hp, p.hp + Math.ceil(p.spec.hp * .3)));
	}
	private setting(key: 'music' | 'effects' | 'level', by: number) {
		const value = this.data[key] + by;
		this.data[key] = key === 'level' ? cycle(this.data.level, by, 3) : Math.max(0, Math.min(10, value));
		this.store();
		this.volume();
	}

	get rows(): Row[] {
		const back = { label: 'Back', go: () => this.back() };
		const home = { label: 'Main menu', go: () => this.home() };
		const manual = { label: 'Controls', go: () => this.reference('manual') };
		const options = { label: 'Options', go: () => this.reference('options') };
		const difficulty = { label: 'Difficulty', value: levels[this.data.level] ?? '', change: (by: number) => this.setting('level', by) };
		const mech = (key: 'left' | 'right', label: string): Row => ({
			label, value: model(this[key]).name, change: (by) => { this[key] = cycle(this[key], by, roster.length); },
		});
		const stage: Row = { label: 'Arena', value: ports[this.stage] ?? '', change: (by) => { this.stage = cycle(this.stage, by, 6); } };
		const dummy: Row = { label: 'Rival', value: dummies[this.dummy] ?? '', change: (by) => { this.dummy = cycle(this.dummy, by, dummies.length); } };
		switch (this.screen) {
			case 'leave': return [
				{ label: 'Stay', go: () => this.home() },
				{ label: 'Playground', go: () => location.assign('../../') },
			];
			case 'title': return [
				{ label: 'Campaign', go: () => this.select('campaign') },
				{ label: 'Versus', go: () => this.select('versus') },
				{ label: 'Survival', go: () => this.select('survival') },
				{ label: 'Training', go: () => this.select('training') },
				options,
			];
			case 'chapters': return [
				...story.slice(0, this.unlocked + 1).map((entry, i) => ({
					label: '0' + (i + 1) + '   ' + entry.title, value: grades[this.medals[i] ?? 0] ?? '', go: () => this.brief(i),
				})),
				difficulty,
			];
			case 'brief': return [{ label: 'Fight', go: () => this.start() }, manual];
			case 'setup': {
				const begin = { label: this.training ? 'Begin training' : 'Fight', go: () => {
					if (this.mode === 'survival') {
						this.streak = 0;
						this.right = rivalId(this.left);
					}
					this.start();
				} };
				const me = mech('left', 'Player 1');
				if (this.training) return [
					me, { label: 'Lesson', value: drills[this.drill] ?? '', change: (by) => { this.drill = cycle(this.drill, by, drills.length); } },
					...(this.drill === 6 ? [dummy] : []), stage, begin, manual,
				];
				if (this.mode === 'survival') return [me, difficulty, begin, manual];
				return [
					me, { label: 'Opponent', value: this.local ? 'Player 2' : 'CPU', change: () => { this.local = !this.local; } },
					mech('right', this.local ? 'Player 2' : 'CPU'), stage, ...(this.local ? [] : [difficulty]), begin, manual,
				];
			}
			case 'options': return [
				...(this.fromPause ? [] : [difficulty]),
				{ label: 'Music', value: this.data.music * 10 + '%', change: (by) => this.setting('music', by) },
				{ label: 'Effects', value: this.data.effects * 10 + '%', change: (by) => this.setting('effects', by) },
				{ label: 'Vibration', value: this.data.rumble ? 'On' : 'Off', change: () => { this.data.rumble = !this.data.rumble; this.store(); } },
				...(this.fromPause ? [] : [manual, { label: 'Credits', go: () => this.reference('credits') }]),
				back,
			];
			case 'pause': return [
				{ label: 'Resume', go: () => this.resume() },
				...(this.training && this.drill === 6 ? [dummy] : []),
				...(this.mode === 'survival' ? [] : [{ label: this.training ? 'Reset lesson' : 'Restart match', go: () => this.start(this.startHealth) }]),
				manual, options, { label: 'Quit match', go: () => this.show('retire') },
			];
			case 'retire': return [back, home];
			case 'result': {
				if (this.mode === 'campaign' && this.won) return [
					{ label: this.stage === 5 ? 'Epilogue' : 'Next chapter', go: () => {
						if (this.stage < 5) this.brief(this.stage + 1);
						else { this.audio.track('ending'); this.show('ending'); }
					} }, home,
				];
				if (this.mode === 'survival' && this.won) return [{ label: 'Next rival', go: () => this.survivalNext() }, home];
				return [
					{ label: this.mode === 'versus' ? 'Rematch' : 'Retry', go: () => {
						if (this.mode === 'survival') this.streak = 0;
						this.start();
					} },
					...(this.mode === 'campaign' ? [manual] : [{ label: 'Mech select', go: () => this.show('setup') }]), home,
				];
			}
			case 'ending': return [{ label: 'Credits', go: () => this.back() }];
			case 'credits': return this.previous === 'options' ? [back] : [home];
			case 'manual': return [back];
			case 'fight': return [];
		}
	}
	navigate(action: Navigation) {
		if (action === 'back' || action === 'pause' && this.screen === 'pause') {
			this.audio.play('cancel');
			this.back();
			return;
		}
		if (this.screen === 'fight') {
			if (action === 'pause') this.pause();
			return;
		}
		const rows = this.rows;
		const row = rows[this.cursor];
		if (!row) return;
		if (action === 'up' || action === 'down') {
			this.cursor = cycle(this.cursor, action === 'up' ? -1 : 1, rows.length);
		} else if (row.change && (action === 'left' || action === 'right' || action === 'ok')) {
			row.change(action === 'left' ? -1 : 1);
			if (this.screen === 'chapters') this.cursor = this.rows.length - 1;
		} else if (action === 'ok' || action === 'pause') {
			this.audio.play('confirm');
			row.go?.();
			return;
		} else return;
		this.audio.play('move');
	}
	private practice(): Command {
		const { p, q, ticks } = this.duel;
		const behavior = this.drill === 6 ? this.dummy : this.drill === 2 ? 1 : this.drill === 3 ? 2 : 0;
		if (behavior === 3) return this.ai(this.duel);
		if (behavior === 1) return { dir: 0, guard: true };
		if (behavior === 2) {
			if (q.x - p.x > 143) return { dir: -1, guard: false };
			if (ready(q) && ticks % 96 === 48) return { ...neutral, move: 'heavy' };
		}
		return neutral;
	}
	private learn() {
		const { p, q, events } = this.duel;
		const hit = events.some(e => e.damage > 0 && e.source === p);
		if (this.drill === 6) {
			if (p.hp === 0 || q.hp === 0) this.startRound();
			return;
		}
		p.hp = p.spec.hp;
		q.hp = q.spec.hp;
		if (this.drill === 5) p.meter = 100;
		if (this.drill === 4 && ready(p)) p.cooldown = 0;
		const done = [q.x - p.x <= 145, p.hits >= 3, events.some(e => e.cue === 'break'),
			p.counter > 0, p.action === 'special' && hit, p.action === 'super' && hit];
		if (done[this.drill]) {
			this.success = 64;
			this.audio.play('win');
		}
	}
	private endRound() {
		const { p, q } = this.duel;
		this.winner = Math.sign(p.hp * q.spec.hp - q.hp * p.spec.hp);
		if (this.winner > 0) this.wins++;
		if (this.winner < 0) this.losses++;
		this.duel.freeze = Math.max(this.duel.freeze, 11);
		this.parries += p.parries;
		this.rivalParries += q.parries;
		this.rivalCombo = Math.max(this.rivalCombo, q.best);
		this.bestCombo = Math.max(this.bestCombo, p.best);
		if (this.winner > 0) this.score += p.hp / p.spec.hp;
		this.outro = 132;
		this.audio.play('ko');
	}
	private result() {
		if (!this.won && this.losses < this.lives) {
			this.round++;
			this.startRound(this.mode === 'survival' ? this.startHealth : 0);
			return;
		}
		if (this.won && this.mode === 'campaign') {
			this.grade = this.percent >= 75 ? 4 : this.percent >= 50 ? 3 : this.percent >= 25 ? 2 : 1;
			const i = this.data.level * 6 + this.stage;
			this.data.medals[i] = Math.max(this.grade, this.data.medals[i] ?? 0);
			this.store();
		}
		if (this.won && this.mode === 'survival') {
			this.streak++;
			this.data.best[this.data.level] = Math.max(this.record, this.streak);
			this.store();
		}
		this.audio.track('silent');
		this.audio.play(this.won || this.local ? 'win' : 'lose');
		this.show('result');
	}
	tick(left: Command, right: Command) {
		if (this.screen !== 'fight') return;
		if (this.count > 0) {
			if (--this.count === 29) this.audio.play('fight');
			if (this.count >= 29) return;
		}
		if (this.success) {
			step(this.duel, neutral, neutral);
			if (!--this.success) { this.drill++; this.startRound(); }
			return;
		}
		if (this.outro) {
			const { p, q } = this.duel;
			if (this.duel.freeze > 0) {
				this.duel.freeze--;
				return;
			}
			if (this.outro === 132) {
				finish(p, this.winner > 0);
				finish(q, this.winner < 0);
			}
			for (const f of [p, q]) {
				f.frame++;
				f.trail = Math.max(f.hp, f.trail - 4);
			}
			// Keep both silhouettes inside the shot while the loser falls.
			const offset = Math.max(0, 116 - p.x) - Math.max(0, q.x - 524);
			p.x += offset * .14;
			q.x += offset * .14;
			if (!--this.outro) this.result();
			return;
		}
		const d = this.duel;
		step(d, left, this.local ? right : this.training ? this.practice() : this.ai(d));
		for (const e of d.events) {
			this.impact(e);
			this.audio.play(e.cue, e.source.id);
		}
		if (this.training) this.learn();
		else if (!d.time || !d.p.hp || !d.q.hp) this.endRound();
	}
}
