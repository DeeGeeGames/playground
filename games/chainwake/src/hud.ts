import type { Battle, Effect, Point } from './rules';
import type { Device } from './controls';
import type { View } from './view';
import { inStrikeLine } from './towing';

const { cos, sin, min, max, PI } = Math;
const tau = 2 * PI;
const paper = '#fff8e1', gold = '#ffce42', mint = '#65ffda', ink = '#051928', red = '#ff503c';
export const clock = function (s: number) {
	return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
};

export class Hud {
	private pulses: (Effect & { age: number })[] = [];
	private hurt = 0;
	private cast = false;
	private moved = false;
	private burst = 0;
	private trail: (Point & { age: number })[] = [];
	constructor(private readonly c: CanvasRenderingContext2D) {}
	reset() {
		this.pulses.length = 0;
		this.hurt = this.burst = 0;
		this.trail = [];
		this.cast = this.moved = false;
	}
	event(e: Effect) {
		if (e.kind === 'hurt') this.hurt = .52;
		if (e.kind === 'cast') this.cast = true;
		if (['hit', 'sink', 'special', 'repair', 'collect', 'splash', 'boost'].includes(e.kind)) this.pulses.push({ ...e, age: 0 });
	}

	draw(v: View, b: Battle, dt: number, device: Device) {
		const c = this.c;
		const { width: w, height: h, unit: u, tilt } = v;
		const ratio = min(2, window.devicePixelRatio, 2400 / w);
		if (c.canvas.width !== Math.round(w * ratio) || c.canvas.height !== Math.round(h * ratio)) {
			c.canvas.width = Math.round(w * ratio);
			c.canvas.height = Math.round(h * ratio);
		}
		c.setTransform(ratio, 0, 0, ratio, 0, 0);
		c.clearRect(0, 0, w, h);
		const { ship, ball, aim, time } = b;
		const s = max(.62, min(h / 720, w / 1110));
		const pos = (p: Point) => ({ x: w / 2 + (p.x - v.x) * u, y: h / 2 + (p.y - v.y) * u * tilt });
		const label = (text: string, x: number, y: number, size: number, color = paper, align: CanvasTextAlign = 'left') => {
			c.textAlign = align;
			c.textBaseline = 'middle';
			c.font = '700 ' + size * s + 'px Condensed, sans-serif';
			c.lineWidth = 3 * s;
			c.strokeStyle = '#031725aa';
			c.lineJoin = 'round';
			c.strokeText(text, x, y);
			c.fillStyle = color;
			c.fillText(text, x, y);
		};
		const ring = (point: Point, r: number, color: string, width = 2, fraction = 1, fill = '', flatten = tilt) => {
			c.beginPath();
			c.ellipse(point.x, point.y, r, r * flatten, 0, -PI / 2, tau * fraction - PI / 2);
			if (fill) { c.fillStyle = fill; c.fill(); }
			c.lineWidth = s * width;
			c.strokeStyle = color;
			c.stroke();
		};
		const bar = (x: number, y: number, width: number, size: number, value: number, color: string) => {
			c.fillStyle = ink;
			c.fillRect(x - s * 2, y - s * 2, width + s * 4, size + s * 4);
			c.fillStyle = '#29404b';
			c.fillRect(x, y, width, size);
			c.fillStyle = color;
			c.fillRect(x, y, width * max(0, min(1, value)), size);
		};
		const player = pos(ship);
		const edge = (p: Point, color: string, size = 1) => {
			const { x, y } = pos(p);
			const l = x - player.x, t = y - player.y;
			const f = max(Math.abs(l) / max(1, (l > 0 ? w - player.x : player.x) - 36 * s),
				Math.abs(t) / max(1, (t > 0 ? h - player.y : player.y) - 95 * s));
			if (f <= 1) return;
			c.save();
			c.translate(player.x + l / f, player.y + t / f);
			c.rotate(Math.atan2(t, l));
			c.scale(size * s, size * s);
			c.beginPath();
			c.moveTo(12, 0); c.lineTo(-9, 10); c.lineTo(-4, 0); c.lineTo(-9, -10); c.closePath();
			c.strokeStyle = ink; c.lineWidth = 3; c.stroke(); c.fillStyle = color; c.fill();
			c.restore();
		};
		if (b.exit) {
			const p = pos(b.exit);
			ring(p, 3.5 * u, mint, 3, 1, '#48ffbb40');
			ring(p, (2.7 + .5 * sin(time * 4)) * u, '#defff890', 2);
			ring(p, 3.5 * u, paper, 8, b.extraction);
			label('EXTRACT', p.x, p.y - 3.7 * u, 23, mint, 'center');
		}
		for (const warn of b.warnings) {
			const p = pos(warn);
			ring(p, warn.radius * u, red, 2.5, 1, '#ff2a175c');
			ring(p, warn.radius * u * (1 - warn.progress), '#fff2cd', 2);
			label('!', p.x, p.y, 28, paper, 'center');
		}
		for (const drop of b.loot) {
			const p = pos(drop);
			p.y -= u * (.28 + .12 * sin(time * 5 + drop.x));
			const scrap = drop.kind === 'scrap';
			const repair = drop.kind === 'repair';
			const r = max(10 * s, u * .68) * (scrap ? .61 : 1);
			c.save();
			c.translate(p.x, p.y);
			c.rotate(PI / 4);
			c.fillStyle = repair ? mint : scrap ? gold : '#9aeaff';
			c.strokeStyle = ink; c.lineWidth = 2.3 * s;
			c.fillRect(-r, -r, r * 2, r * 2); c.strokeRect(-r, -r, r * 2, r * 2);
			c.rotate(-PI / 4); c.fillStyle = ink;
			if (repair) {
				c.fillRect(-r * .75, -r * .2, r * 1.5, r * .4);
				c.fillRect(-r * .2, -r * .75, r * .4, r * 1.5);
			} else c.fillRect(-r * .5, -r * .5, r, r);
			c.restore();
		}
		const boss = b.foes.find(foe => foe.boss);
		const primed = ball.state === 'tow' && ball.charge === 1;
		let linedUp = 0;
		for (const foe of b.foes) {
			edge(foe, red, .8);
			const p = pos(foe);
			const r = foe.radius * u;
			if (primed && inStrikeLine(b, foe)) {
				linedUp++;
				c.setLineDash([5 * s, 4 * s]);
				ring(p, r + .6 * u, ink, 5);
				ring(p, r + .6 * u, gold, 3);
				c.setLineDash([]);
			}
			if (!foe.boss) bar(p.x - r * .7, p.y - r - .82 * u, 1.4 * r, 4 * s, foe.hp / foe.maxHp, '#ff654a');
			if (foe.tell <= 0) continue;
			c.save();
			c.translate(p.x, p.y);
			c.scale(1, tilt);
			c.rotate(foe.aim);
			const charge = foe.kind === 'ram' || (foe.kind === 'dredger' && foe.attack % 2 === 0);
			const length = (charge ? foe.boss ? 22 : 19.5 : 7) * u;
			c.fillStyle = '#ff361944';
			c.fillRect(r, -.4 * u, length, .8 * u);
			c.fillStyle = foe.tell < .28 ? '#fff0b5' : '#ff6042';
			c.fillRect(r, -1.5 * s, length * (1 - foe.tell), 3 * s);
			c.restore();
		}
		if (b.convoy && !b.exit) {
			const p = pos(b.convoy);
			bar(p.x - 2 * u, p.y - 3.25 * u, 4 * u, 6 * s, b.convoy.hp / b.convoy.maxHp, mint);
		}
		if (b.goal) edge(b.goal, b.exit || b.convoy ? mint : gold, 1.34);
		for (const shot of b.shots) {
			const p = pos(shot);
			const r = max(shot.radius * u, 6 * s);
			const mine = shot.kind === 'mine';
			if (!mine) {
				c.save();
				c.translate(p.x, p.y);
				c.rotate(Math.atan2(shot.vy * tilt, shot.vx));
				c.fillStyle = '#ff6b2cb3';
				c.fillRect(-r * 3.6, -r * .54, 3.6 * r, r);
				c.restore();
			}
			ring(p, r, ink, 4, 1, mine ? ink : '#fff7a1', 1);
			ring(p, r, red, 2.5, 1, '', 1);
			if (mine) label('×', p.x, p.y, 22, sin(time * 8) > 0 ? red : gold, 'center');
		}
		if (b.invincible > 0) ring(player, u * 2.3, '#a4fff2b5', 3, 1, '#60ffee28');
		// Leave a short hot wake on both strokes. The glow remains visible
		// over rocks so the return path is legible even where the chain dips.
		const orb = pos(ball);
		orb.y -= .5 * u;
		this.trail = this.trail.filter(point => (point.age += dt) < .15);
		if (ball.state === 'cast' || ball.state === 'reel') {
			this.trail.push({ x: ball.x, y: ball.y, age: 0 });
		}
		if (this.trail.length > 1) {
			c.lineCap = 'round';
			for (const dot of this.trail) {
				const start = pos(dot);
				const heat = 1 - dot.age / .15;
				c.globalAlpha = heat * .18;
				c.strokeStyle = ball.charge === 1 ? '#fff686' : '#ff9826';
				c.lineWidth = u * 1.24 * heat;
				c.beginPath();
				c.moveTo(start.x, start.y - .5 * u);
				c.lineTo(orb.x, orb.y);
				c.stroke();
			}
			c.lineCap = 'butt';
			c.globalAlpha = 1;
		}
		if (ball.state === 'ready') {
			const end = pos({ x: ship.x + cos(aim) * b.range, y: ship.y + sin(aim) * b.range });
			c.setLineDash([.27 * u, .33 * u]);
			c.beginPath();
			c.moveTo(player.x + cos(aim) * 2.4 * u, player.y + sin(aim) * 2.4 * u * tilt);
			c.lineTo(end.x, end.y);
			c.lineWidth = 4 * s; c.strokeStyle = '#17233288'; c.stroke();
			c.lineWidth = 2.2 * s; c.strokeStyle = '#ffec98'; c.stroke();
			c.setLineDash([]);
			ring(end, u, '#ffebb4', 2);
			ring(end, .17 * u, gold, 2, 1, gold);
		} else {
			const p = orb;
			const hot = ball.charge >= 1;
			c.beginPath();
			c.moveTo(player.x, player.y - .5 * u);
			c.lineTo(p.x, p.y);
			c.lineWidth = hot ? 9 * s : 2 * s;
			c.strokeStyle = hot ? '#ffd94c66' : '#fff4c660';
			c.stroke();
			if (hot) {
				c.lineWidth = 2.2 * s;
				c.strokeStyle = '#fffaab';
				c.stroke();
			}
			ring(p, 1.19 * u, '#ffaf3c90', 2, 1, '', 1);
			ring(p, 1.24 * u, ball.charge >= 1 ? '#ffffbf' : gold, 4, ball.charge, '', 1);
			if (primed) {
				const cue = linedUp ? 'RELEASE  ×' + linedUp : 'STEER';
				label(cue, max(55 * s, min(w - 55 * s, p.x)), max(21 * s, p.y - 1.8 * u), 19, gold, 'center');
			}
		}
		this.pulses = this.pulses.filter(e => {
			e.age += dt;
			const age = e.age / (e.kind === 'special' ? .64 : .42);
			if (age >= 1) return false;
			const p = pos(e);
			c.globalAlpha = 1 - age;
			if (e.kind === 'collect' || e.kind === 'repair') {
				label(e.kind === 'repair' ? '+ HULL' : '+', p.x, p.y - age * 3 * u, 23, mint, 'center');
			} else {
				const water = ['boost', 'splash', 'special'].includes(e.kind);
				ring(p, u * e.size * (water ? 1 : 2) * Math.sqrt(age), water ? '#c8ffff' : '#ffec9a', 6 - 5 * age, 1, age < .22 ? '#fff7d765' : '');
			}
			c.globalAlpha = 1;
			return true;
		});
		this.hurt = max(0, this.hurt - dt);
		const shade = c.createLinearGradient(0, 0, 0, h);
		shade.addColorStop(0, '#041829af'); shade.addColorStop(.18, '#04182900');
		shade.addColorStop(.8, '#04182900'); shade.addColorStop(1, '#041829bd');
		c.fillStyle = shade; c.fillRect(0, 0, w, h);
		if (this.hurt > 0 || ship.hp < .26 * ship.maxHp) {
			c.globalAlpha = max(this.hurt, ship.hp < .26 * ship.maxHp ? .13 + .07 * sin(time * 5) : 0);
			const vignette = c.createRadialGradient(w / 2, h / 2, h / 4, w / 2, h / 2, w / 1.7);
			vignette.addColorStop(0, '#f1200b00'); vignette.addColorStop(1, '#ff2c15');
			c.fillStyle = vignette; c.fillRect(0, 0, w, h);
			c.globalAlpha = 1;
		}
		const pad = 30 * s;
		const small = w < 730;
		const compact = w < 590 * s;
		const touch = device === 'touch';
		const right = w - pad - (device === 'pad' ? 0 : 56 * s);
		label(b.objective.toUpperCase(), pad, 38 * s, 27);
		label(clock(time) + '    /    ' + b.scrap * 10 + ' CR', pad, 66 * s, 19, gold);
		label(b.score.toLocaleString('en-US'), right, 38 * s, 30, paper, 'right');
		if (b.combo > 1 && b.comboTime > 0) {
			label('×' + min(10, b.combo) + ' CHAIN', right, 67 * s, 22, gold, 'right');
			bar(right - 80 * s, 82 * s, 80 * s, 3 * s, b.comboTime, gold);
		}
		if (boss || (b.convoy && !b.exit)) {
			const target = boss ?? b.convoy;
			const y = (small ? 93 : 35) * s;
			if (target) {
				label(boss ? b.bossName.toUpperCase() : 'FREIGHTER', w / 2, y, 23, paper, 'center');
				bar(w / 2 - 130 * s, y + 17 * s, 260 * s, 8 * s, target.hp / target.maxHp, boss ? red : mint);
			}
		}
		const left = touch || compact ? w / 2 - 100 * s : pad;
		const base = h - 32 * s;
		label('HULL   ' + Math.ceil(ship.hp) + ' / ' + ship.maxHp, left, base - 24 * s, 22);
		bar(left, base - s, 200 * s, 12 * s, ship.hp / ship.maxHp, ship.hp <= 30 ? red : gold);
		if (!touch) {
			for (const [i, value] of [b.special, b.boost].entries()) {
				const x = compact ? w / 2 - (i ? 156 : -11) * s : w - pad - (145 + i * 166) * s;
				const row = compact ? base - 61 * s : base;
				const text = i ? device === 'pad' ? 'LT   BOOST' : 'SHIFT   BOOST' : device === 'pad' ? 'LB   BURST' : 'F   BURST';
				label(text, x, row - 22 * s, 21, value >= 1 ? paper : '#b5cad6');
				bar(x, row, 145 * s, 10 * s, value, i ? paper : mint);
			}
		}
		if (Math.hypot(ship.vx, ship.vy) > 1) this.moved = true;
		let hint = '';
		if (b.special < 1) this.burst = time + 2;
		if (b.result !== 'playing') hint = b.reason;
		else if (b.messageTime > 0) hint = b.message;
		else if (b.special >= 1 && time < this.burst) hint = (device === 'pad' ? 'LB   ' : touch ? '' : 'F   ') + 'Burst ready';
		else if (b.mission === 0 && !b.exit && time < 25) {
			const key = device === 'pad' ? 'RT' : touch ? 'Cast' : 'Space';
			if (primed && b.foes.length) hint = linedUp ? 'Release to cut through marked ships' : 'Steer the chain across a ship';
			else if (!this.cast) hint = 'Tap ' + key + ' to strike twice';
			else if (!this.moved) hint = (device === 'pad' ? 'Left stick' : touch ? 'Left pad' : 'WASD') + ' to steer';
			else if (time < 14) hint = 'Hold ' + key + ' to charge  •  Release to reel';
		}
		if (hint) {
			const y = h - (touch || compact ? 160 : 107) * s;
			c.font = '700 ' + 23 * s + 'px Condensed, sans-serif';
			const width = c.measureText(hint).width + 38 * s;
			c.fillStyle = '#051928e6';
			c.fillRect((w - width) / 2, y - 19 * s, width, 40 * s);
			label(hint, w / 2, y, 23, paper, 'center');
		}
	}
}
