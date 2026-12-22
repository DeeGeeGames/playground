import { Sound } from './audio';
import { buy, deploy, endTurn, faction, newCampaign, settleBattle, stepCPU } from './campaign';
import { center, plotting, zoom, type Box } from './chart';
import { act, aiAction, autoBattle, reachable, shot, stats, type Action, type Hex, type Unit } from './combat';
import { same } from './field';
import { kinds, seed, Session, weaponTime, type Modal } from './state';

const cycle = function (ids: number[], id: number, step: number) {
	return ids[(ids.indexOf(id) + ids.length + step) % ids.length] ?? id;
};

export class Game {
	s = new Session();
	sound = new Sound();
	box: Box = { x: 0, y: 0, w: 1, h: 1 };
	constructor() {
		this.resume();
	}
	private resume() {
		const s = this.s;
		s.plan = null;
		s.from = null;
		s.anim = null;
		s.focus = '';
		s.toast = '';
		s.modal = null;
		s.delay = 0.4;
		if (s.c.winner !== null) {
			this.open('finish');
			this.sound.play(s.c.winner === 0 ? 'win' : 'loss');
		} else if (s.war) {
			s.id = s.war.to;
			if (s.war.battle.winner !== null) this.result();
			else {
				this.selectUnit();
				if (s.side === 1) s.notice('Incoming attack · Defend ' + s.planet.name, 1.5);
			}
		}
		s.save();
	}
	open(modal: Modal | null, focus = '') {
		const s = this.s;
		s.modal = modal;
		s.toast = '';
		s.focus = focus;
		s.dirty = true;
	}
	back() {
		const s = this.s;
		if (s.modal === 'result' || s.modal === 'finish') return;
		if (s.modal) {
			this.open(s.c.winner !== null ? 'finish' : null);
			return;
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
		s.cursor = h;
		s.focus = '';
		s.dirty = true;
		const target = b.units.find(t => t.hp && same(h, t));
		if (target?.side === s.side) {
			if (target.done) s.notice('Unit already acted', 1);
			else this.selectUnit(target);
			return;
		}
		if (!u) return;
		const plan = s.plan;
		if (target) {
			if (plan?.type === 'fire' && plan.target === target.id) return this.battleAction(plan);
			if (plan && plan.type !== 'fire') {
				s.notice('Confirm or cancel the maneuver first', 1.1);
				return;
			}
			if (!shot(b, u, target)) {
				s.notice(stats[target.kind].name + ' · ' + target.hp + ' HP · Out of range', 1.2);
				return;
			}
			s.plan = { type: 'fire', id: u.id, target: target.id };
		} else if (reachable(b, u).some(v => same(v, h))) {
			if (plan?.type === 'move' && same(plan.to, h)) return this.battleAction(plan);
			s.plan = { type: 'move', id: u.id, to: { q: h.q, r: h.r } };
		} else {
			s.plan = null;
			s.notice(u.moved ? 'Fire or guard' : 'Outside movement range', 1);
		}
		this.sound.play('tap');
	}
	private battleAction(action: Action) {
		const s = this.s,
			war = s.war;
		if (!war || s.anim) return;
		const before = war.battle;
		war.battle = act(before, action);
		if (before === war.battle) return;
		s.toast = '';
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
		s.anim = {
			before,
			action,
			elapsed: 0,
			duration: fire ? 0.87 + aimTime : action.type === 'guard' ? 0.22 : 0.55,
			impact: false,
			aimTime,
			fired: false,
		};
		if (!fire)
			this.sound.play(
				action.type === 'guard' ? 'guard' : action.type === 'move' && before.theater === 'ground' ? 'step' : 'move',
			);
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
		s.cargo = [...s.origin.roster];
		this.open('deploy', 'send');
	}
	command(id: string) {
		const s = this.s,
			c = s.c,
			u = s.unit;
		this.sound.play('tap');
		s.dirty = true;
		if (id === 'menu' || id === 'log' || id === 'help') return this.open(id);
		if (id === 'resume' || id === 'cancel' || id === 'close') return this.back();
		if (id === 'new') return this.open('new');
		if (id === 'cadet' || id === 'captain' || id === 'admiral') {
			s.difficulty = id;
			return;
		}
		if (id === 'size9' || id === 'size12' || id === 'size15') {
			s.size = id === 'size9' ? 9 : id === 'size12' ? 12 : 15;
			return;
		}
		if (id === 'start') {
			s.c = newCampaign(seed(), s.size, s.difficulty);
			s.id = 0;
			s.camera = { x: 0, y: 0, zoom: 1 };
			this.resume();
			this.sound.play('launch');
			return;
		}
		if (id === 'exit') {
			window.location.href = '../../';
			return;
		}
		if (id === 'fullscreen') {
			const fail = () => s.notice('Fullscreen needs a tap or key press');
			if (document.fullscreenElement) void document.exitFullscreen().catch(fail);
			else void document.documentElement.requestFullscreen().catch(fail);
			return;
		}
		if (id === 'music' || id === 'sound' || id === 'fast') {
			if (id === 'fast') s.fast = !s.fast;
			else s[id] = (s[id] + 1) % 4;
			s.save();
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
			if (!c.war) {
				this.showSelected();
				if (!s.modal) s.notice(c.log[0] ?? '');
			} else this.sound.play('launch');
			return;
		}
		if (id === 'auto' && s.war && s.war.battle.winner === null) return this.open('auto');
		if (id === 'resolve' && s.war) {
			s.anim = null;
			s.war.battle = autoBattle(s.war.battle);
			this.result();
			s.save();
			return;
		}
		if (!s.ready) return;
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
		if (id === 'send' && s.origin) {
			if (!deploy(c, s.origin.id, s.id, s.cargo)) return;
			this.resume();
			if (!s.modal && !s.battle) s.notice(c.log[0] ?? '');
			this.sound.play('launch');
			return;
		}
		for (const k of kinds) {
			if (id === 'buy' + k && buy(c, s.id, k)) {
				s.save();
				this.sound.play('build');
			}
			if (id === 'plus' + k) {
				s.cargo.push(k);
				if (s.usingPad && s.cargo.filter(t => t === k).length === s.origin?.roster.filter(t => t === k).length)
					s.focus = 'minus' + k;
			}
			if (id === 'minus' + k) {
				s.cargo.splice(s.cargo.indexOf(k), 1);
				if (s.usingPad && !s.cargo.includes(k)) s.focus = 'plus' + k;
			}
		}
	}
	update(delta: number) {
		const s = this.s,
			c = s.c;
		if (s.toast && (s.toastTime -= delta) <= 0) s.notice('');
		if (s.modal) return;
		const dt = delta * (s.fast ? 2 : 1);
		s.time += delta;
		if (s.anim) {
			const a = s.anim;
			a.elapsed += dt;
			if (!a.fired && a.action.type === 'fire' && weaponTime(a) >= 0) {
				a.fired = true;
				const attacker = a.before.units[a.action.id],
					target = a.before.units[a.action.target];
				this.sound.play(attacker && target && shot(a.before, attacker, target)?.broadside ? 'broadside' : 'fire');
			}
			if (!a.impact && weaponTime(a) >= 0.36 && a.action.type === 'fire') {
				a.impact = true;
				s.dirty = true;
				this.sound.play(s.battle?.units[a.action.target]?.hp ? 'hit' : 'kill');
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
		for (let i = 0; i < (eliminated ? 16 : 1) && c.winner === null; i++) stepCPU(c);
		if (c.war || c.winner !== null) return this.resume();
		if (s.ready) {
			s.notice('Turn ' + c.round + ' · Your command', 1.4);
			this.sound.play('turn');
		} else if (eliminated) s.notice('Fleet lost · Resolving the war');
		else s.notice(last !== c.log[0] ? (c.log[0] ?? '') : faction[c.active] + ' is moving');
		s.delay = eliminated ? 0 : 0.67;
		s.save();
	}
}
