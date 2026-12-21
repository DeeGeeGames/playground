import { aura, beam, bolt, clash, dashTrail, enemyCharge, impact, shield, slash, type Plasma } from './plasma';
import { afterimage, drawHero, type Pose } from './hero';
import { drawFoe } from './foes';
import { bossBeam } from './encounter';
import { disc, swingTime } from './fight';
import {
	clamp,
	dashFrames,
	dashTrailTime,
	distance,
	floor,
	stand,
	tau,
	viewOffset,
	type Foe,
	type Run,
} from './model';
import { coral, ellipse, glow, gold, ink, line, poly, scenery, text, white, type Art, type Brush } from './paint';

const { sin, cos, abs, min } = Math;
const foe = function (c: Brush, fx: Plasma, s: Run, f: Foe, t: number, reduced: boolean) {
	if (f.tell && !f.attack) {
		const strong = bossBeam(f);
		const reach = strong ? 1550 : f.kind === 'archer' ? 490 : 184;
		const dx = f.direction.x;
		const dy = f.direction.y;
		const x = f.x + dx * reach;
		const y = f.y + dy * reach;
		c.save();
		c.globalAlpha = min(1, f.tell * 6);
		const normal = strong ? 29 : 9;
		const warning = c.createLinearGradient(f.x - dy * normal, f.y + dx * normal, f.x + dy * normal, f.y - dx * normal);
		warning.addColorStop(0, '#ff164600');
		warning.addColorStop(0.38, '#ff163d7d');
		warning.addColorStop(0.5, '#ff1655ef');
		warning.addColorStop(0.62, '#ff163d7d');
		warning.addColorStop(1, '#ff164600');
		line(c, warning, normal * 2, f.x, f.y, x, y);
		const trace = c.createLinearGradient(f.x, f.y, x, y);
		trace.addColorStop(0, '#ffe3b7');
		trace.addColorStop(0.85, '#fff4cedd');
		trace.addColorStop(1, '#ff846800');
		line(c, trace, strong ? 2 : 1.5, f.x, f.y, x, y);
		c.restore();
		glow(c, '#ff0537', f.x, f.y, f.r * (1 + f.tell));
	}
	const rate = f.kind === 'hound' ? 2.35 : f.kind === 'ray' ? 2.85 : f.boss ? 0.72 : 1.45;
	const tilt = f.tilt;
	drawFoe(c, f.kind, f.x, f.y, f.turn, (t * rate + f.id * 0.23) % 1, f.tell, f.hurt / (reduced ? 0.58 : 0.12), tilt);
	if (s.p.charge && !f.boss && distance(f, s.p) < 320) {
		text(c, 'LV ' + f.level, f.x, f.y - f.r - 32, 20, s.level >= f.level + 2 ? gold : white, 'center');
	}
	if (!f.boss && f.hp < f.max) {
		c.fillStyle = ink;
		c.fillRect(f.x - 22, f.y - f.r - 18, 44, 6);
		c.fillStyle = s.level >= f.level + 2 ? gold : coral;
		c.fillRect(f.x - 21, f.y - f.r - 17, (42 * f.hp) / f.max, 4);
	}
	if (f.tell && !f.attack) {
		const dx = f.turn * (f.kind === 'oni' ? 27 : f.kind === 'seraph' ? 30 : f.kind === 'eclipse' ? 35 : f.r);
		const dy = f.kind === 'oni' ? 7 : f.kind === 'seraph' ? -5 : f.kind === 'eclipse' ? -24 : 0;
		const x = f.x + cos(tilt) * dx - sin(tilt) * dy;
		const y = f.y + sin(tilt) * dx + cos(tilt) * dy;
		const r = (f.boss ? 37 : 14) * f.tell;
		enemyCharge(c, fx, x, y, r);
	}
};

const fighter = function (c: Brush, fx: Plasma, s: Run, t: number, reduced: boolean) {
	const p = s.p;
	aura(c, fx, s, reduced ? 0 : t);
	let pose: Pose = 'idle';
	let phase = (t * 0.87) % 1;
	if (p.down || (s.state === 'lost' && p.y === stand && !p.fall)) {
		pose = 'down';
		phase = s.state === 'lost' ? 0.2 : 1 - p.down * 2;
	} else if (p.fall) {
		pose = p.vy < -126 ? 'hurt' : 'fall';
		phase = p.vy < -126 ? (p.vy + 405) / 279 : min(1, (p.vy + 126) / 620);
	} else if (p.dash) {
		pose = 'dash';
		phase = p.dash.frame / (dashFrames - 1);
	} else if (p.swing) {
		pose = p.step === 3 ? 'spin' : p.step === 2 ? 'kick' : 'jab';
		phase = 1 - p.swing / swingTime(p.step);
	} else if (p.beam || p.charge || p.shield) {
		pose = p.beam ? 'cast' : p.charge ? 'charge' : 'guard';
		const held = p.beam || p.charge || p.shield;
		phase = held < 0.16 ? held / 0.16 : 0.93 + cos(held * 19) * 0.07;
	} else if (p.hurt) {
		pose = 'hurt';
		phase = 1 - p.hurt / 0.16;
	} else if (p.cast || p.shell || p.flare) {
		pose = p.cast ? 'cast' : p.shell ? 'guard' : 'charge';
		phase = p.cast || p.shell || p.flare;
	} else if (p.flight && p.y < stand) {
		pose = 'fly';
		phase = (t * 1.6) % 1;
	} else if (p.y < stand) {
		pose = 'jump';
		phase = clamp((p.vy + 690) / 1380, 0, p.y < stand - 25 ? 0.86 : 1);
	} else if (abs(p.vx) > 42) {
		pose = 'run';
		phase = p.stride % 1;
	}
	c.save();
	if (p.inv && !p.dash?.cometHits && !reduced && !p.down && sin(t * 39) > 0.3) c.globalAlpha = 0.63;
	const shake = !reduced && p.swing && s.freeze ? 3.4 * sin(s.freeze * 136) : 0;
	c.translate(p.x + shake, p.y);
	drawHero(c, p, pose, phase, t);
	c.restore();
	if (p.swing && p.turn === p.facing && phase > 0.2 && phase < 0.79) slash(c, fx, s, phase);
	if (p.shell) {
		c.save();
		c.globalAlpha = p.shell;
		shield(c, fx, s, reduced ? 0 : t);
		c.restore();
	}
	if (p.fall || p.down) return;
	for (let n = 0; n < s.skills.orbit; n++) {
		const pos = disc(s, n);
		c.save();
		c.translate(pos.x, pos.y);
		if (!reduced) c.rotate(t * 16);
		glow(c, '#ff8200ca', 0, 0, 42);
		const blade = c.createRadialGradient(0, 0, 3, 0, 0, 30);
		blade.addColorStop(0, gold);
		blade.addColorStop(0.35, white);
		blade.addColorStop(0.71, '#fff283');
		blade.addColorStop(1, '#ff720053');
		for (let j = 0; j < 3; j++) {
			c.rotate(tau / 3);
			poly(c, blade, -5, 0, 3, -11, 27, -3, 11, 0, 0, 9);
		}
		ellipse(c, ink, 0, 0, 6);
		glow(c, gold, 0, 0, 5);
		c.restore();
	}
};

export const battle = function (c: Brush, art: Art, fx: Plasma, s: Run, reduced: boolean) {
	const t = reduced ? 0 : s.elapsed;
	const heat = s.p.burn > 0;
	c.save();
	c.translate(s.shake * sin(t * 160), s.shake * sin(t * 123) * 0.56);
	const offset = viewOffset(s);
	scenery(c, art, s.stage, s.camera, offset.y, t);
	c.translate(offset.x, offset.y);
	for (const f of [s.p, ...s.foes]) ellipse(c, '#080712ac', f.x, floor + 3, 46, 6);
	for (const d of s.drops) {
		glow(c, '#ffb526ce', d.x, d.y, 23);
		poly(c, gold, d.x - 6, d.y, d.x, d.y - 9, d.x + 6, d.y, d.x, d.y + 9);
		poly(c, white, d.x - 6, d.y, d.x, d.y - 9, d.x + 3, d.y, d.x, d.y + 6);
	}
	for (const f of s.foes) if (abs(f.x - s.camera) < 798) foe(c, fx, s, f, reduced ? s.elapsed * 0.65 : t, reduced);
	for (const v of s.sparks) {
		if (v.kind !== 'dash') continue;
		c.globalAlpha = (dashTrailTime - v.t) * (v.cometEnd ? 0.9 : 2);
		afterimage(c, v.x, v.y, v.size, v.dashY, v.phase);
		c.globalAlpha = 1;
		if (v.cometEnd || s.skills.flame) dashTrail(c, fx, v, s.p.heat, !!s.skills.flame);
	}
	fighter(c, fx, s, s.elapsed, reduced);
	for (const b of s.shots) if (!b.enemy) bolt(c, fx, b);
	for (const { ray, heat, life } of s.trails) {
		c.save();
		c.globalAlpha = life * 0.58;
		beam(c, { ...ray, width: ray.width * life }, t, heat);
		c.restore();
	}
	for (const ray of s.rays) {
		c.save();
		c.globalAlpha = ray.intensity ?? 0.54;
		beam(c, { ...ray, width: ray.visualWidth ?? ray.width }, t, s.p.heat);
		c.restore();
	}
	const [enemy, hero] = s.rays;
	if (s.clash && enemy && hero) {
		const x = (enemy.end.x + hero.end.x) / 2;
		const y = (enemy.end.y + hero.end.y) / 2;
		clash(c, fx, { x, y }, t, heat);
	}
	for (const v of s.sparks) if (v.kind !== 'dash') impact(c, fx, v);
	// Enemy shots pass through beams and bursts, so keep them visible throughout.
	for (const b of s.shots) if (b.enemy) bolt(c, fx, b);
	c.restore();
};
