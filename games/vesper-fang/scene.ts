import type { Bells } from './bells';
import { Dojo } from './mastery';
import { possibleRoutes, specialNames } from './sword';
import { technique } from './techniques';
import { armory, command, inputs } from './training';
import { drawActor } from './actors';
import { progress } from './trials';
import type { Fight } from './impact';
import type { Battle } from './contract';
import { danger, Effects, gold, ice, ivory, meter, projectile, red, text } from './effects';
import { prompts, type Device } from './input';
import { chamber, region, type Run } from './journey';
import type { Profile } from './save';
import { drawForeground, drawStage } from './stage';

type Pen = CanvasRenderingContext2D;
const load = function(path: string) {
	const img = new Image();
	img.src = './' + path + '.webp';
	return img;
};

const arrow = function(c: Pen, side: number, y: number, time: number) {
	c.save();
	c.translate(640 + side * (605 + 5 * Math.sin(time * 6)), y);
	c.scale(side, 1);
	c.beginPath();
	c.moveTo(-12, -14);
	c.lineTo(12, 0);
	c.lineTo(-12, 14);
	c.lineTo(-6, 0);
	c.closePath();
	c.lineWidth = 5;
	c.strokeStyle = '#12101f';
	c.stroke();
	c.fillStyle = gold;
	c.fill();
	c.restore();
};

const field = function(c: Pen, b: Battle, time: number, bells: Bells | undefined) {
	c.save();
	c.translate(-b.camera, 0);
	bells?.draw(c, b, time);
	for (const a of b.warnings) danger(c, a);
	const visible = b.enemies.filter(e => e.x >= b.camera - 230 && e.x < b.camera + 1510);
	for (const actor of [...visible, b.hero]) {
		if (actor.grounded) {
			c.fillStyle = '#080b17a5';
			c.beginPath();
			c.ellipse(actor.x, actor.y, 47, 7, 0, 0, Math.PI * 2);
			c.fill();
		}
		drawActor(c, actor, time);
		if (actor === b.hero) continue;
		const boss = b.options.room === 4;
		const y = actor.y - (boss ? 205 : actor.kind === 'hound' ? 83 : actor.elite || actor.kind === 'brute' ? 149 : 122);
		if (!boss && (actor.hp < actor.maxHp || actor.elite)) {
			meter(c, actor.x - 35, y, 70, 6, actor.hp / actor.maxHp, actor.elite ? gold : red);
		}
		if (actor.move === 'windup') text(c, '!', actor.x, y - 10, 39 + actor.progress * 10, actor.progress > .76 ? ivory : gold);
	}
	for (const s of b.shots) projectile(c, s);
	c.restore();
	drawForeground(c, b, time);
	let left;
	let right;
	for (const e of b.enemies) {
		if (e.x < b.camera && (!left || e.x > left.x)) left = e;
		if (e.x > b.camera + 1280 && (!right || e.x < right.x)) right = e;
	}
	if (left) arrow(c, -1, left.y - 82, time);
	if (right) arrow(c, 1, right.y - 82, time);
};

const coaching = function(c: Pen, b: Fight, r: Run, device: Device, profile: Profile, dojo: Dojo) {
	const w = r.weapon ?? 'katana';
	const rank = r.rank ?? 0;
	const pin = profile.pinned[w];
	const move = pin && technique(w, pin);
	const training = r.mode === 'dojo';
	if (training) text(c, armory[w].name.toUpperCase() + '  ·  RANK ' + rank, 640, 85, 22, ice);
	if (move && move.rank <= rank) {
		const reps = training ? '   ×' + (dojo.reps.get(move.route) ?? 0) : '';
		const cost = move.cost ? '   ·   ' + move.cost + ' focus' : '';
		const tone = b.focus < move.cost ? gold : ice;
		const face = b.input.roll?.face ?? b.hero.face;
		text(c, move.name + '   ' + command(device, move.route, face) + cost + reps, 640, 120, 24, tone);
	}
	if (b.result !== 'active') return;
	const choices = rank ? possibleRoutes(b) : [];
	if (choices.length) {
		const hints = choices.map(id => {
			const m = technique(w, id);
			if (!m) return '';
			const button = inputs(device, id).at(-1);
			return button + '  ' + m.name + (m.cost > b.focus ? '  ·  Need ' + m.cost : '');
		});
		text(c, hints.join('      /      '), 640, r.room === 4 ? 600 : 664, 25, gold);
	} else if (training && !move) {
		text(c, dojo.goal(device, specialNames[r.art]), 640, 660, 26, gold);
	}
	return choices.length > 0;
};

const lesson = function(b: Fight, r: Run, device: Device) {
	if (b.result !== 'active' || r.trial || r.mode === 'dojo' || r.room === 4) return '';
	const p = prompts[device];
	if (b.riposte > 0) return p.light + '   Riposte now';
	if (r.stage !== 0) return '';
	if (r.room === 0) {
		if (!b.kills) {
			const parry = device === 'touch' ? p.parry : p.parry + ' to parry';
			return 'Hold ' + p.light + ' for a combo   ·   ' + parry + ' as ! turns white';
		}
		if (b.kills === 1) return 'Defeat all foes to advance   ·   Bells grant focus';
		if (b.kills >= 3) return p.jump + ' twice to climb   ·   ' + p.parry + ' to reflect arrows';
		const move = device === 'keys' ? 'A / D' : 'Left stick';
		return move + ' to move   ·   ' + p.dash + ' to dodge through foes';
	}
	if (r.room === 1 && !b.skyfalls) return 'Skyfall    ↑ + ' + p.heavy + '  ›  ' + p.jump + '  ›  ' + p.light + '  ›  ' + p.heavy;
	if (r.room === 2) return 'Ring all three bells for +8 life';
	return '';
};

const hud = function(c: Pen, b: Fight, r: Run, device: Device, icons: HTMLImageElement, profile: Profile, dojo: Dojo) {
	const h = b.hero;
	const p = prompts[device];
	const area = region(r.stage);
	const boss = r.room === 4 ? b.enemies[0] : undefined;
	const shade = c.createLinearGradient(0, 0, 0, 158);
	shade.addColorStop(0, '#020811dd');
	shade.addColorStop(1, '#02081100');
	c.fillStyle = shade;
	c.fillRect(0, 0, 1280, 158);
	if (icons.naturalWidth) {
		c.save();
		c.beginPath();
		c.arc(70, 67, 43, 0, Math.PI * 2);
		c.fillStyle = '#081121';
		c.fill();
		c.lineWidth = 2;
		c.strokeStyle = '#c3a564';
		c.stroke();
		c.clip();
		c.drawImage(icons, 1280, 752, 256, 256, 31, 26, 83, 83);
		c.restore();
	}
	meter(c, 127, 40, 255, 21, h.hp / h.maxHp, h.hp < h.maxHp * .25 ? '#fc3055' : '#ec4938');
	text(c, h.hp + ' / ' + h.maxHp, 250, 59, 23);
	meter(c, 124, 72, 226, 10, b.focus / 100, ice);
	text(c, b.focus >= 100 ? device === 'touch' ? 'BURST READY' : p.burst + '  BURST' : 'FOCUS  ' + Math.floor(b.focus), 120, 109, 21, ice, 'left');
	text(c, r.flask ? p.flask + (device === 'touch' ? ' +' : '  HEAL +') + r.medicine : 'EMPTY', 253, 109, 21, r.flask ? gold : '#a1a3b7', 'left');
	if (b.dashCooldown > 0) meter(c, 47, 114, 53, 4, 1 - b.dashCooldown / (.58 * (1 - .15 * (r.relics.mist ?? 0))), ivory);
	text(c, r.mode === 'dojo' ? 'DOJO' : area.name.toUpperCase(), 640, 53, 30);
	if (r.mode !== 'dojo') {
		for (let i = 0; i < 5; i++) {
			c.save();
			c.translate(574 + i * 33, 78);
			c.rotate(Math.PI / 4);
			c.fillStyle = i <= r.room ? gold : '#111423';
			c.strokeStyle = i === r.room ? ivory : '#bc9857';
			c.lineWidth = i === r.room ? 3 : 1;
			c.fillRect(-6, -6, 12, 12);
			c.strokeRect(-6, -6, 12, 12);
			c.restore();
		}
	}
	const remaining = b.enemies.length + (b.enemies.length === 1 ? '  FOE LEFT' : '  FOES LEFT');
	text(c, boss ? Math.ceil(100 * boss.hp / boss.maxHp) + '%  LIFE' : r.mode === 'dojo' ? 'BEST  ' + b.best : remaining, 1164, 57, 28, gold, 'right');
	if (b.combo > 1) {
		const grade = b.combo >= 30 ? 'S+' : b.combo >= 20 ? 'S' : b.combo >= 12 ? 'A' : b.combo >= 7 ? 'B' : 'C';
		const tone = b.combo >= 12 ? gold : ice;
		text(c, grade, 66, 219, 78, tone);
		text(c, b.combo + ' HITS', 118, 201, 36, ivory, 'left');
		meter(c, 119, 211, 117, 6, b.comboTime, tone);
	}
	const showing = coaching(c, b, r, device, profile, dojo);
	if (boss) {
		const y = device === 'touch' ? 645 : 656;
		text(c, area.boss.toUpperCase(), 640, y, 31);
		meter(c, 409, y + 13, 462, 13, boss.hp / boss.maxHp, red);
	}
	if (b.time < 1.6 && b.result === 'active' && r.mode !== 'dojo') {
		c.save();
		c.globalAlpha = Math.min(1, (1.6 - b.time) * 2);
		text(c, (r.trial?.name ?? (boss ? area.boss : chamber(r)) ?? '').toUpperCase(), 640, 178, 47, ivory);
		c.restore();
	}
	return showing ? '' : lesson(b, r, device);
};

export class Scene {
	constructor(private readonly hint: HTMLElement) {}
	fx = new Effects();
	bells?: Bells;
	dojo = new Dojo();
	private art = [0, 1, 2, 3].map(n => load(String(n)));
	private icons = load('relics');

	draw(c: Pen, b: Fight, r: Run, profile: Profile, device: Device, time: number) {
		const bg = this.art[r.stage];
		if (!bg) return;
		c.save();
		if (profile.shake && this.fx.shake > 0) {
			c.translate((Math.random() - .5) * this.fx.shake, (Math.random() - .5) * this.fx.shake);
		}
		drawStage(c, b, time, bg);
		field(c, b, time, this.bells);
		this.fx.draw(c, b.camera, profile.numbers);
		c.restore();
		const message = hud(c, b, r, device, this.icons, profile, this.dojo);
		if (this.hint.textContent !== message) this.hint.textContent = message;
		if (r.trial) {
			const task = r.trial;
			const score = progress(b, task, this.bells?.count ?? 0);
			const count = task.goal === 'clear' || task.goal === 'survive' ? '' : '   ' + score + '/' + task.target;
			text(c, task.objective + count + '   ·   ' + Math.max(0, Math.ceil(task.limit - b.time)) + 's', 640, 121, 25, gold);
		}
		if (this.bells?.total) {
			const name = r.trial?.goal === 'bells' ? 'BELLS' : 'BONUS BELLS';
			text(c, this.bells.count + ' / ' + this.bells.total + '  ' + name, 1164, 87, 22, ivory, 'right');
		}
		if (b.focus >= 25) {
			text(c, '↓ + ' + prompts[device].heavy + '   ' + specialNames[r.art].toUpperCase(), 1164, 120, 22, ice, 'right');
		}
	}
}
