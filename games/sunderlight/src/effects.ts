import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { power, type Duel } from './duel';

const blue = ['#193cff', '#009fff', '#52fbff', '#e0ffff'] as const;
const gold = ['#cd0848', '#ff5216', '#ffbe23', '#fff7ba'] as const;
type Paint = typeof blue | typeof gold;
const { sin, cos, PI } = Math;
type Point = { x: number; y: number };
const tau = PI * 2;

// All energy contours are drawn in the plane of the shot, anchored to the
// animated palms. This keeps even very distant attacks readable at TV scale.
export const effects = function (canvas: HTMLCanvasElement, camera: PerspectiveCamera) {
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');
	const screen = function (p: Vector3, lift = 0) {
		const v = p.clone();
		v.y += lift;
		v.project(camera);
		return { x: (v.x + 1) * canvas.width / 2, y: (1 - v.y) * canvas.height / 2, visible: Math.abs(v.z) < 1 };
	};
	const glow = function (p: Point, size: number, color: string) {
		const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size);
		gradient.addColorStop(0, color);
		gradient.addColorStop(1, color.slice(0, 7) + '00');
		ctx.fillStyle = gradient;
		ctx.fillRect(p.x - size, p.y - size, size * 2, size * 2);
	};
	const orb = function (p: Point, r: number, color: string) {
		ctx.beginPath();
		ctx.arc(p.x, p.y, r, 0, tau);
		ctx.fillStyle = color;
		ctx.fill();
	};
	const streak = function (p: Point, x: number, y: number, w: number, color: string) {
		ctx.beginPath();
		ctx.moveTo(p.x, p.y);
		ctx.lineTo(x, y);
		ctx.strokeStyle = color;
		ctx.lineWidth = w;
		ctx.stroke();
	};
	const burst = function (p: Point, r: number, t: number, c: Paint, clash = false) {
		const frame = Math.floor(t * 22);
		glow(p, 5.8 * r, c[1] + 'dc');
		glow(p, r * 3, c[2]);
		ctx.save();
		ctx.translate(p.x, p.y);
		for (let i = 0; i < 36; i++) {
			const length = r * (1.65 + cos(i * 173 + frame) + (i % 6) * 0.43);
			ctx.rotate(tau / 36);
			ctx.fillStyle = i % 3 ? c[3] : c[2];
			ctx.beginPath();
			ctx.moveTo(0, -r * 0.22);
			ctx.lineTo(length, 0);
			ctx.lineTo(r * 0.7, r * 0.15);
			ctx.fill();
			const a = (i * 0.629 + t * (1 + i % 4 / 3)) % 1;
			const x = (1 + a * 4) * r;
			streak({ x, y: 0 }, x + (1 - a) * r, 0, 2, i % 2 ? '#fff' : c[2]);
		}
		ctx.restore();
		orb(p, r, '#fff');
		if (!clash) return;
		for (const side of [1, -1]) {
			ctx.beginPath();
			ctx.moveTo(p.x, p.y);
			for (let i = 1; i < 15; i++) {
				ctx.lineTo(p.x + r * (sin(i * 24 + frame) * i * 0.09 + cos(i + frame)), p.y + side * r * i * 0.53);
			}
			ctx.strokeStyle = c[2];
			ctx.lineWidth = r * 0.13;
			ctx.stroke();
			ctx.lineWidth = r * 0.05;
			ctx.strokeStyle = '#fff';
			ctx.stroke();
		}
	};
	const beam = function (a: Point, b: Point, r: number, t: number, colors: Paint, jet = false) {
		const span = Math.hypot(b.x - a.x, b.y - a.y);
		ctx.save();
		ctx.translate(a.x, a.y);
		ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
		for (const [s, color] of [[3.5, colors[0] + '30'], [2.2, colors[1] + '79'], [1.58, colors[0]], [1.42, colors[1]],
			[1.13, colors[2]], [0.83, colors[3]], [0.59, '#fff']] as const) {
			ctx.fillStyle = color;
			ctx.beginPath();
			for (const side of [-1, 1]) {
				for (let i = 0; i <= 70; i++) {
					const u = (side === -1 ? i : 70 - i) / 70;
					const x = span * u;
					const ripple = 0.12 * sin(x / 13 - t * 30 + side * 4) + 0.065 * sin(x / 6 - t * 23 + s);
					const flare = 0.45 * Math.max(0, 1 - (span - x) / (r * 4)) ** 2;
					ctx.lineTo(x, side * r * (0.9 + ripple + flare) * s * (jet ? 1 - u : 1));
				}
			}
			ctx.fill();
		}
		for (let i = 0; i < 35; i++) {
			const u = (i * 0.63 + t * (1.12 + i % 5 * 0.16)) % 1;
			const x = span * u;
			const y = (i % 2 ? 1 : -1) * r * (0.83 + 1.8 * (i * 0.267 % 1));
			streak({ x, y }, Math.max(0, x - r * (1 + i % 5)), y, 1 + r * 0.052, i % 3 ? colors[2] : '#fff');
		}
		ctx.restore();
		glow(a, r * 4, colors[2]);
		orb(a, r * 1.12, '#fff');
	};
	const aura = function (p: Point, size: number, t: number, colors: Paint, hot: boolean) {
		const frame = Math.floor(t * 18);
		glow(p, size * 1.65, colors[1] + '75');
		for (let i = 0; i < 36; i++) {
			const u = (i * 0.34 + t * (0.7 + i % 4 * 0.25)) % 1;
			const v = (i * 1.367) % 1;
			const x = (v - 0.5) * 2 * size;
			const y = p.y + size * (0.9 - 2.5 * u);
			const length = size * (0.1 + 0.47 * Math.abs(sin(frame + i)));
			const paint = hot && i % 4 === 0 ? '#ff285a' : colors[2];
			ctx.fillStyle = paint + '8c';
			ctx.beginPath();
			ctx.moveTo(p.x + x, y);
			ctx.lineTo(p.x + x * 1.15, y - length);
			ctx.lineTo(p.x + x * 0.8, y + length * 0.46);
			ctx.fill();
			streak({ x: p.x + x * 1.2, y }, p.x + x * 1.18, y - size * 0.09, 1.8, colors[3]);
		}
	};
	return function (d: Duel, a: Vector3, b: Vector3, hand: Vector3, other: Vector3, t: number, battle: boolean) {
		const w = canvas.width, h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		const unit = Math.min(w / 1360, h / 800);
		if (!battle) {
			for (let i = 0; i < 56; i++) {
				const x = ((i * 0.637 + t * (0.011 + i % 3 * 0.004)) % 1) * w;
				const y = (1 - (i * 0.391 + 0.02 * t) % 1) * h + 26 * sin(t + i);
				glow({ x, y }, unit * (5 + i % 6), '#ff9a344d');
				streak({ x, y }, x + unit * (2 + i % 6), y - unit * 2, unit * 2, '#ffcf7fda');
			}
			return;
		}
		const hero = screen(a, 1.3), enemy = screen(b, 1.3);
		const left = screen(hand), right = screen(other);
		const size = Math.max(9 * unit, Math.abs(screen(a).y - hero.y));
		const enemySize = Math.max(11 * unit, Math.abs(screen(b).y - enemy.y));
		const f = d.hero;
		const clash = d.phase === 'clash', impact = d.phase === 'impact';
		if (clash || impact) {
			const travel = Math.min(1, (d.duration - d.clock) * 3.6);
			const k = MathUtils.clamp(d.front * 0.5 + 0.5, 0, 1);
			const front = { x: left.x + (right.x - left.x) * k, y: left.y + (right.y - left.y) * k };
			const tip = function (p: Point) {
				return impact ? front : { x: p.x + (front.x - p.x) * travel, y: p.y + (front.y - p.y) * travel };
			};
			const scale = Math.min(unit * 26, size * 0.43);
			if (clash || d.impactWon) aura(hero, size * 0.75, t, blue, d.excess > 0.5);
			if (clash || !d.impactWon) aura(enemy, size * 0.8, t, gold, d.fury);
			if (clash || d.clock > 0.57) {
				if (clash || d.impactWon) beam(left, tip(left), scale * (clash ? 0.46 + power(d) * 0.65 : 2), t, blue);
				if (clash || !d.impactWon) beam(right, tip(right), scale * (clash ? 0.46 + d.rival * 0.65 : 2), t, gold);
			}
			if (impact || travel === 1) burst(front, scale * (impact ? 4.8 * d.clock ** 2 : 2.1 + sin(t * 37) * 0.17), t, d.impactWon && impact ? blue : gold, true);
			else {
				orb(tip(left), scale * (0.6 + power(d) * 0.73), blue[3]);
				orb(tip(right), scale * (0.6 + d.rival * 0.73), gold[3]);
			}
			return;
		}
		if (enemy.visible && !d.firing && a.distanceTo(b) > 8) {
			const gap = enemySize * 0.92 + 14 * unit;
			const mark = (d.phase === 'tell' ? '#ffac4b' : '#fff5d7');
			ctx.save();
			ctx.translate(enemy.x, enemy.y);
			ctx.strokeStyle = '#280d20c4';
			ctx.fillStyle = mark;
			ctx.lineWidth = 1.3 * unit;
			for (const s of [-1, 1]) {
				ctx.beginPath();
				ctx.moveTo(s * gap, 0);
				ctx.lineTo(s * (gap + 8 * unit), 10 * unit);
				ctx.lineTo(s * (gap + 6 * unit), 0);
				ctx.lineTo(s * (gap + 8 * unit), -10 * unit);
				ctx.closePath();
				ctx.stroke();
				ctx.fill();
			}
			ctx.restore();
		}
		if (d.charging || d.excess > 0.2 || f.windup) aura(hero, size * 0.73, t, blue, d.excess > 0.65);
		if (f.boosting || f.quick || f.rising || f.velocity.length() > 33) {
			const foot = screen(a, 0.4);
			const trail = screen(a.clone().addScaledVector(f.velocity, -0.045), 0.3);
			if (trail.visible) beam(foot, trail, unit * (f.boosting ? 12 : 6), t, blue, true);
			for (let i = 0; i < 60; i++) {
				const offset = (i * 0.3183 + t * 1.79) % 1;
				const reach = 0.34 + offset * 0.46;
				const x = cos(i * 7.59) * w, y = sin(i * 7.59) * h;
				streak({ x: w / 2 + x * reach, y: h / 2 + y * reach },
					w / 2 + x * (reach + 0.065), h / 2 + y * (reach + 0.065), unit * (1.2 + i % 3), '#c4ffff8b');
			}
		}
		if (d.phase === 'tell') {
			aura(enemy, enemySize, t, gold, d.fury);
			const charge = 1 - d.clock / d.duration;
			if (d.attack !== 'tide' && d.attack !== 'salvo') {
				const mark = screen(d.target, 1);
				if (mark.visible) streak(right, mark.x, mark.y, unit * (2 + charge * 4), d.clock > 0.35 ? '#ff4827ba' : '#fffcbd');
			}
			glow(right, enemySize * (1.3 + charge), '#ff5025');
			orb(right, (6 + charge * 12) * unit, '#fff1bd');
		}
		if (d.firing) {
			const r = unit * (7 + power(d) * 9);
			beam(left, enemy, r, t, blue);
			burst(enemy, r * 1.22, t, blue);
		}
		if (d.flash) {
			streak(left, enemy.x, enemy.y, d.flash * 45 * unit, '#e6ffff');
			burst(enemy, unit * d.flash * 188, t, blue);
		}
		if (d.phase === 'ray') {
			const end = screen(b.clone().addScaledVector(d.travel, b.distanceTo(a)), 1);
			beam(right, end, unit * (d.attack === 'sun' ? 44 : 20), t, gold);
			burst(end, unit * 21, t, gold);
		}
		for (const shot of d.shots) {
			if (shot.wave) continue;
			const p = screen(shot.origin, 1.1);
			if (!p.visible) continue;
			const r = unit * Math.min(45, 8 + 185 / (1 + camera.position.distanceTo(shot.origin)));
			beam(screen(shot.origin.clone().addScaledVector(shot.velocity, -0.083), 1.1), p, r * 0.46, t, gold);
			glow(p, r * 2.7, '#ff4023');
			orb(p, r * 0.68, '#fff2ac');
		}
		if (d.hit) burst(hero, size * d.hit * 0.89, t, gold);
	};
};
