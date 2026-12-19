import type { CombatEvent, Point } from './combat';
import { halo, label, ring, star, tau, unit, type Pen } from './paint';

interface Spark extends Point {
	vx: number;
	vy: number;
	age: number;
	life: number;
	r: number;
	color: string;
}
interface Flash extends CombatEvent { age: number; life: number }

const palette = ['#fff7c6', '#ffa8d5', '#ffc348', '#fff', '#a4ffff'];
export const createEffects = function () {
	let sparks: Spark[] = [];
	let flashes: Flash[] = [];
	let shock = 0;
	let pain = 0;
	const scatter = function (at: Point, count: number, spread: number, r: number) {
		for (let i = 0; i < count; i++) {
			const a = Math.random() * tau;
			const speed = (0.35 + Math.random()) * spread;
			sparks.push({
				x: at.x, y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
				age: 0, r: (Math.random() + 0.3) * r, life: 0.19 + Math.random() * 0.45,
				color: palette[i % palette.length] ?? 'white',
			});
		}
	};
	const apply = function (event: CombatEvent, reduced: boolean) {
		const { kind } = event;
		const small = kind === 'hit' || kind === 'star' || kind === 'cast';
		const big = kind === 'win' || kind === 'burst';
		if (kind === 'hurt') pain = 0.34;
		if (!reduced && (big || kind === 'hurt' || kind === 'roar')) shock = big ? 0.4 : 0.23;
		if (kind === 'roar' || kind === 'warning' || kind === 'tongue' || kind === 'lose') return;
		if (!reduced || !small) scatter(event, reduced ? 4 : big ? 86 : small ? 3 : 18, big ? 520 : small ? 85 : 183, small ? 4 : 8);
		if (kind !== 'cast' && kind !== 'star') {
			const life = kind === 'ready' ? 1.15 : big ? 0.83 : kind === 'hit' ? 0.12 : 0.53;
			flashes.push({ ...event, age: 0, life });
		}
	};
	const advance = function (dt: number) {
		shock = Math.max(0, shock - dt);
		pain = Math.max(0, pain - dt);
		for (const s of sparks) {
			s.x += s.vx * dt;
			s.y += s.vy * dt;
			s.vy += 175 * dt;
			s.age += dt;
		}
		sparks = sparks.filter(s => s.age < s.life);
		for (const f of flashes) f.age += dt;
		flashes = flashes.filter(f => f.age < f.life);
	};
	const shake = function (p: Pen) {
		if (shock > 0) p.translate(Math.sin(shock * 110) * shock * 14, Math.cos(shock * 51) * shock * 10);
	};
	const draw = function (p: Pen) {
		p.save();
		for (const f of flashes) {
			const { x, y, age, life, kind } = f;
			const t = age / life;
			p.globalAlpha = unit((1 - t) * 2.5);
			if (kind === 'ready') {
				label(p, 'Burst ready!', 480, 88 - t * 8, 22, '#ffe88a');
			} else if (kind === 'heal' || kind === 'reflect' || kind === 'hurt') {
				const color = kind === 'hurt' ? '#ff94b5' : '#a6ffff';
				label(p, kind === 'hurt' ? '−1' : kind === 'heal' ? '+1' : 'Reflect!', x, y - 40 - 36 * t, 18, color);
			} else if (kind === 'hit') {
				star(p, x, y, 21 - t * 17, '#fffadc', '', age * 8, 4);
			} else if (kind !== 'dash') {
				const big = kind === 'burst' || kind === 'win';
				const r = big ? 40 + t * 930 : 10 + t * 42;
				p.globalAlpha = 1 - t;
				ring(p, x, y, r, '#ff9acd', big ? 14 : 3);
				ring(p, x, y, r + 3, '#fff9ba', big ? 5 : 1.5);
				if (big) halo(p, x, y, r, '#ffb8ec95');
			}
		}
		for (const s of sparks) {
			const fade = 1 - s.age / s.life;
			p.globalAlpha = unit(fade * 2.4);
			star(p, s.x, s.y, s.r * fade, s.color, '', s.age * 3, 4);
		}
		if (pain > 0) {
			p.globalAlpha = pain * 1.7;
			const g = p.createRadialGradient(480, 270, 150, 480, 270, 525);
			g.addColorStop(0, '#fd3d7000');
			g.addColorStop(1, '#ff164e');
			p.fillStyle = g;
			p.fillRect(0, 0, 960, 540);
		}
		p.restore();
	};
	return { apply, advance, shake, draw, recoil: function () { return Math.min(1, (0.34 - pain) / 0.1, pain / 0.2); } };
};
export type Effects = ReturnType<typeof createEffects>;
