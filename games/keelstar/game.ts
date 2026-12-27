import { Sound } from './audio';
import { buy, deploy, endTurn, faction, newCampaign, settleBattle, stepCPU } from './campaign';
import { center, plotting, revealSelection, zoom, type Box } from './chart';
import { act, aiAction, autoBattle, distance, reachable, shot, stats, type Action, type Hex, type Unit } from './combat';
import { same } from './field';
import { boostContact, kinds, landing, salvo, seed, Session, strides, weaponTime, type Modal } from './state';

const cycle = function (ids: number[], id: number, step: number) {
	return ids[(ids.indexOf(id) + ids.length + step) % ids.length] ?? id;
};

export class Game {
	private readonly parents: { modal: Modal; focus: string }[] = [];
	sound = new Sound();
	box: Box = { x: 0, y: 0, w: 1, h: 1 };
	constructor(readonly s = new Session()) {}

	private resume(checkpoint = true) {
		const s = this.s;
		s.onTitle = false;
		s.lastHit = null;
		this.open(null);
		s.plan = null;
		s.from = null;
		s.anim = null;
		s.descent = null;
		s.delay = 0.4;
		if (s.c.winner !== null) {
			s.id = s.c.lastStand?.world ?? s.c.finalWorld ?? s.id;
			s.camera = { x: 0, y: 0, zoom: 1 };
			this.open('finish');
			this.sound.play(s.c.winner === 0 ? 'victory' : 'defeat');
		} else if (s.war) {
			s.id = s.war.to;
			// Only a new engagement may be delegated by this preference.
			// Continuing a save must not issue orders on the player's behalf.
			if (checkpoint && s.delegateSafe && s.war.battle.winner === null) {
				const outcome = autoBattle(s.war.battle);
				if (outcome.winner === s.side && outcome.units.every(u => u.side !== s.side || u.hp > 0)) {
					s.war.battle = outcome;
					s.war.delegated = true;
				}
			}
			if (s.war.battle.winner !== null) this.result();
			else {
				this.selectUnit();
				if (checkpoint && s.war.battle.theater === 'ground') {
					s.descent = 0;
					this.sound.play('jets', s.fast ? 2 : 1);
				}
				if (s.side === 1) s.notice('Incoming attack · Defend ' + s.planet.name, 1.5);
			}
		}
		if (checkpoint) s.save();
	}
	open(modal: Modal | null, focus = '') {
		this.parents.length = 0;
		this.show(modal, focus);
	}
	private enter(modal: Modal, focus = '') {
		const s = this.s;
		if (s.modal) this.parents.push({ modal: s.modal, focus: s.focus });
		this.show(modal, focus);
	}
	private show(modal: Modal | null, focus: string) {
		const s = this.s;
		s.modal = modal;
		s.toast = '';
		s.focus = focus;
		s.dirty = true;
	}
	back() {
		const s = this.s;
		if (s.modal === 'result' || s.modal === 'finish' || s.modal === 'title') return;
		if (s.modal) {
			const parent = this.parents.pop();
			return this.show(parent?.modal ?? null, parent?.focus ?? '');
		}
		s.focus = '';
		if (s.plan) s.plan = null;
		else if (s.from !== null) {
			s.id = s.from;
			s.from = null;
			this.showSelected();
		} else this.open('menu');
		s.dirty = true;
	}
	showSelected() {
		const s = this.s;
		const p = plotting(s, this.box)[s.id];
		const { x, y, w, h } = this.box;
		if (p && (p.x < x + p.r || p.y < y + p.r || p.x > x + w - p.r || p.y > y + h - p.r - 30)) center(s, this.box);
		revealSelection(s, this.box);
	}
	private selectUnit(prefer?: Unit) {
		const s = this.s;
		const chosen = prefer ?? s.battle?.units.find(u => u.side === s.side && !u.done && u.hp > 0);
		s.selected = chosen?.id ?? -1;
		s.cursor = chosen ?? { q: 0, r: 0 };
		s.plan = null;
		s.focus = '';
		s.dirty = true;
	}
	cycle(step: number) {
		const s = this.s;
		if (s.battle) {
			if (!s.ready) return;
			s.descent = null;
			const units = s.battle.units.filter(u => u.hp && u.side === s.side && !u.done);
			this.selectUnit(
				s.battle.units[
					cycle(
						units.map(u => u.id),
						s.selected,
						step,
					)
				],
			);
		} else {
			s.id = cycle(s.origin?.links ?? s.c.planets.map(p => p.id), s.id, step);
			this.showSelected();
		}
		s.dirty = true;
	}
	cell(h: Hex) {
		const s = this.s,
			b = s.battle,
			u = s.unit;
		if (!b || !s.ready) return;
		s.descent = null;
		s.cursor = h;
		s.focus = '';
		s.dirty = true;
		const target = b.units.find(t => t.hp && same(h, t));
		if (target?.side === s.side) {
			if (target.done) this.reject('Unit already acted');
			else this.selectUnit(target);
			return;
		}
		if (!u) return;
		const plan = s.plan;
		if (target) {
			if (plan?.type === 'fire' && plan.target === target.id) return this.battleAction(plan);
			if (plan && plan.type !== 'fire') {
				this.reject('Confirm or cancel the maneuver first');
				return;
			}
			if (!shot(b, u, target)) {
				this.reject(stats[target.kind].name + ' · ' + target.hp + ' HP · Out of range');
				return;
			}
			s.plan = { type: 'fire', id: u.id, target: target.id };
		} else if (reachable(b, u).some(v => same(v, h))) {
			if (plan?.type === 'move' && same(plan.to, h)) return this.battleAction(plan);
			s.plan = { type: 'move', id: u.id, to: { q: h.q, r: h.r } };
		} else {
			s.plan = null;
			return this.reject(u.moved ? 'Fire or guard' : 'Outside movement range');
		}
		this.sound.play('tap');
	}
	reject(reason: string) {
		this.sound.play('deny');
		this.s.notice(reason, 1.4);
	}
	private battleAction(action: Action) {
		const s = this.s,
			war = s.war;
		if (!war || s.anim) return;
		const before = war.battle;
		war.battle = act(before, action);
		if (before === war.battle) return;
		if (before.turn === s.side) {
			if (action.type !== 'end') s.lastHit = null;
			s.toast = '';
		} else if (action.type === 'fire') s.toast = '';
		s.plan = null;
		s.focus = '';
		s.save();
		if (action.type === 'end') {
			this.selectUnit();
			s.delay = 0.37;
			this.sound.play('turn');
			return;
		}
		const fire = action.type === 'fire';
		const aimTime = fire && before.theater === 'ground' ? 0.22 : 0;
		const walker = before.theater === 'ground' && action.type === 'move' ? before.units[action.id] : undefined;
		const span = walker && action.type === 'move' ? distance(walker, action.to) : 0;
		const travel = span > 1 ? 'boost' : span ? 'march' : null;
		const duration = fire ? salvo.duration + aimTime : action.type === 'guard' ? 0.22
			: travel === 'boost' ? 0.52 + span * 0.12 : walker?.kind === 'titan' ? 0.92 : 0.55;
		s.anim = {
			before,
			action,
			elapsed: 0,
			duration,
			travel,
			impact: false,
			aimTime,
			fired: false,
		};
		if (!fire && travel !== 'march')
			this.sound.play(action.type === 'guard' ? 'guard' : travel === 'boost' ? 'jets' : 'move', s.fast ? 2 : 1);
	}
	private result() {
		this.open('result');
		this.sound.play(this.s.battle?.winner === this.s.side ? 'win' : 'loss');
	}
	private pass() {
		const s = this.s;
		this.open(null);
		if (s.battle) this.battleAction({ type: 'end' });
		else {
			endTurn(s.c);
			s.delay = 0.2;
			s.save();
		}
	}
	private load() {
		const s = this.s;
		if (!s.origin) return;
		s.manifest = s.origin.roster.map(kind => ({ kind, aboard: true }));
		this.open('deploy', 'send');
	}
	command(id: string) {
		const s = this.s,
			c = s.c,
			u = s.unit;
		this.sound.play('tap');
		s.dirty = true;
		if (id === 'title') {
			s.onTitle = true;
			return this.open('title');
		}
		if (id === 'retry') {
			s.readSlot();
			this.open('title');
			if (s.slot === 'failed') s.notice('Still unable to load. Your save is untouched.');
			return;
		}
		if (id === 'continue' && s.hasCampaign) return this.resume(false);
		if (id === 'save') {
			s.save();
			s.notice(s.saved ? 'Campaign saved' : 'Save failed. Keep this tab open.');
			return;
		}
		if (id === 'settings') return this.enter('settings', 'music');
		if (id === 'menu' || id === 'log' || id === 'help' || id === 'credits')
			return this.enter(id);
		if (id === 'resume' || id === 'cancel' || id === 'close') return this.back();
		if (id === 'new') {
			s.size = c.size;
			s.difficulty = c.difficulty;
			return this.enter('new', s.slot === 'empty' ? 'start' : 'size' + s.size);
		}
		if (id === 'cadet' || id === 'captain' || id === 'admiral') {
			s.difficulty = id;
			return;
		}
		if (id === 'size9' || id === 'size12' || id === 'size15') {
			s.size = id === 'size9' ? 9 : id === 'size12' ? 12 : 15;
			return;
		}
		if (id === 'start' && s.slot !== 'empty') return this.enter('replace', 'cancel');
		if (id === 'rematch' && c.winner !== null) return this.enter('rematch', 'cancel');
		const replay = id === 'replay' && s.modal === 'rematch' && c.winner !== null;
		if (id === 'start' || id === 'replace' || id === 'temporary' || replay) {
			if (!replay) s.slot = id === 'temporary' ? 'temporary' : 'campaign';
			s.saved = s.slot === 'campaign';
			s.c = replay ? newCampaign(c.seed, c.size, c.difficulty) : newCampaign(seed(), s.size, s.difficulty);
			s.id = 0;
			s.camera = { x: 0, y: 0, zoom: 1 };
			this.resume();
			this.sound.play('launch');
			return;
		}
		if (id === 'exit' && !s.saved) return this.enter('leave', 'cancel');
		if (id === 'exit' || id === 'leave') {
			window.location.href = '../../';
			return;
		}
		if (id === 'fullscreen') {
			const fail = () => s.notice('Fullscreen needs a tap or key press');
			if (document.fullscreenElement) void document.exitFullscreen().catch(fail);
			else void document.documentElement.requestFullscreen().catch(fail);
			return;
		}
		if (id === 'music' || id === 'sound' || id === 'fast' || id === 'delegateSafe') {
			if (id === 'fast' || id === 'delegateSafe') s[id] = !s[id];
			else s[id] = (s[id] + 1) % 4;
			s.savePreferences();
			return;
		}
		if (id === 'plus' || id === 'minus') return zoom(s, this.box, id === 'plus' ? 1.23 : 1 / 1.23);
		if (id === 'center') {
			s.camera = { x: 0, y: 0, zoom: 1 };
			return;
		}
		if (id === 'home') {
			s.id = c.planets.find(a => a.owner === 0)?.id ?? s.id;
			this.showSelected();
			return;
		}
		if (id === 'next' || id === 'prev' || id === 'cycle') return this.cycle(id === 'prev' ? -1 : 1);
		if (id === 'settle') {
			settleBattle(c);
			this.resume();
			if (c.winner !== null) return;
			if (!c.war) {
				if (c.captures?.length && c.active !== 0 && s.planet.owner !== 0) this.sound.play('capture');
				if (!s.modal) s.notice(c.log[0] ?? '');
			}
			return;
		}
		if (id === 'auto' && s.war && s.war.battle.winner === null) return this.open('auto');
		if (id === 'resolve' && s.war) {
			s.war.delegated = true;
			s.anim = null;
			s.descent = null;
			s.lastHit = null;
			s.war.battle = autoBattle(s.war.battle);
			this.result();
			s.save();
			return;
		}
		if (!s.ready) return;
		s.descent = null;
		if (id === 'end') {
			if (!s.battle && !c.orders) this.pass();
			else this.open('end', 'pass');
			return;
		}
		if (id === 'pass') return this.pass();
		if (s.battle) {
			s.focus = '';
			if (id === 'apply' && s.plan) return this.battleAction(s.plan);
			if (!u) return;
			if (id === 'guard') return this.battleAction({ type: 'guard', id: u.id });
			if (id === 'left' || id === 'right') {
				s.plan = { type: 'rotate', id: u.id, step: id === 'left' ? -1 : 1 };
				if (s.usingPad) s.focus = 'apply';
			}
			return;
		}
		if (id === 'build') return this.open('build');
		if (id === 'route') {
			s.from = s.id;
			s.id = s.planet.links[0] ?? s.id;
			s.focus = '';
			this.showSelected();
			return;
		}
		if (id === 'attack') s.from = s.invasionSource?.id ?? null;
		if (id === 'deploy' || id === 'attack') return this.load();
		if (id === 'leadspace' || id === 'leadground') return s.cycleFormation(id === 'leadspace' ? 'space' : 'ground');
		if (id === 'send' && s.origin) {
			if (!deploy(c, s.origin.id, s.id, s.cargo)) return;
			this.resume();
			if (c.winner !== null) return;
			if (!s.modal && !s.battle) s.notice(c.log[0] ?? '');
			if (s.descent === null && !s.war?.delegated) this.sound.play('launch');
			return;
		}
		for (const k of kinds) {
			if (id === 'buy' + k && buy(c, s.id, k)) {
				s.save();
				this.sound.play('build');
			}
			const add = id === 'plus' + k;
			if (add || id === 'minus' + k) {
				const available = s.manifest.filter(t => t.kind === k && t.aboard !== add);
				const unit = add ? available[0] : available.at(-1);
				if (unit) unit.aboard = add;
				if (s.usingPad && available.length === 1) s.focus = (add ? 'minus' : 'plus') + k;
				return;
			}
		}
	}
	update(delta: number) {
		const s = this.s,
			c = s.c;
		if (s.toast && (s.toastTime -= delta) <= 0) s.notice('');
		if (s.onTitle || s.modal === 'finish') s.time += delta;
		if (s.modal) return;
		const speed = s.fast && s.battle ? 2 : 1;
		const dt = delta * speed;
		s.time += delta;
		if (s.descent !== null && s.battle) {
			// Only the attackers drop. The board accepts player orders during
			// arrival and skips the remaining flourish on the first order.
			const previous = s.descent;
			s.descent += dt;
			let last = 0;
			for (const unit of s.battle.units) {
				if (unit.side !== 0) continue;
				last = landing.fall + unit.id * landing.stagger;
				if (previous < last && s.descent >= last) this.sound.play('land', speed);
			}
			if (s.descent < last + landing.settle) return;
			s.descent = null;
		}
		if (s.anim) {
			const a = s.anim;
			const previous = a.elapsed / a.duration;
			a.elapsed += dt;
			const progress = a.elapsed / a.duration;
			if (a.travel === 'march' && a.action.type === 'move' && Math.floor(strides(progress)) > Math.floor(strides(previous)))
				this.sound.play(a.before.units[a.action.id]?.kind === 'titan' ? 'stomp' : 'step', speed);
			if (a.travel === 'boost' && previous < boostContact && progress >= boostContact) this.sound.play('land', speed);
			if (!a.fired && a.action.type === 'fire' && weaponTime(a) >= 0) {
				a.fired = true;
				const attacker = a.before.units[a.action.id],
					target = a.before.units[a.action.target];
				this.sound.play(
					attacker && target && shot(a.before, attacker, target)?.broadside ? 'broadside' : 'fire',
					speed,
					weaponTime(a),
				);
			}
			if (!a.impact && weaponTime(a) >= salvo.impact && a.action.type === 'fire') {
				a.impact = true;
				s.dirty = true;
				const attacker = a.before.units[a.action.id];
				const target = a.before.units[a.action.target];
				if (attacker && target) {
					const hit = shot(a.before, attacker, target);
					if (hit) s.lastHit = { shot: hit, attacker, target };
				}
				this.sound.play(s.battle?.units[a.action.target]?.hp ? 'hit' : 'kill', speed);
			}
			if (a.elapsed < a.duration) return;
			s.anim = null;
			s.dirty = true;
			if (s.battle?.winner != null) this.result();
			else if (s.battle?.turn === s.side) {
				this.selectUnit(s.unit?.done ? undefined : s.unit);
				if (!s.unit) this.battleAction({ type: 'end' });
			}
			s.delay = 0.15;
			return;
		}
		if ((s.delay -= dt) > 0) return;
		if (s.battle) {
			if (s.battle.winner !== null) this.result();
			else if (s.battle.turn !== s.side) this.battleAction(aiAction(s.battle));
			else if (!s.unit) this.battleAction({ type: 'end' });
			return;
		}
		if (c.active === 0 || c.winner !== null) return;
		const eliminated = !c.planets.some(p => p.owner === 0);
		const last = c.log[0];
		const count = c.captures?.length;
		for (let i = 0; i < (eliminated ? 16 : 1) && c.winner === null; i++) stepCPU(c);
		if (c.war || c.winner !== null) return this.resume();
		if (!eliminated && c.captures?.length !== count) this.sound.play('capture');
		if (s.ready) {
			s.notice(c.captures?.length ? '' : 'Turn ' + c.round + ' · Your command', 1.4);
			this.sound.play('turn');
		} else if (eliminated) s.notice('Fleet lost · Resolving the war');
		else s.notice(last !== c.log[0] ? (c.log[0] ?? '') : faction[c.active] + ' is moving');
		s.delay = eliminated ? 0 : 0.67;
		s.save();
	}
}
