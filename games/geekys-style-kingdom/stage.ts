import { drawAnimal, type Animal } from './critters';
import { clamp, gloss, heart, mix, oval, place, shape, star, type Pen } from './ink';
import { drawHero, type Hero } from './geeky';
import { colors } from './battle';
import { animals, teas } from './looks';
import { cakeStand, cup, pot, toolArt } from './props';
import { drawVillain } from './villain';
import type { Game } from './game';

const mascot = function(c: Pen, g: Game, a: Animal, mood: Parameters<typeof drawAnimal>[3]) {
	drawAnimal(c, a, g.time + animals.indexOf(a) * .37, mood);
	if (!g.save.groomed.includes(a)) return;
	const y = a === 'bunny' || a === 'fox' ? -136 : -125;
	place(c, -12, y, .78, Math.sin(g.time * 3) * .06);
	shape(c, 'M-22 20 C-43 -19 10 -13 37 -30 Q53 -5 26 10 L36 12 Q20 33 -5 16 Q7 10 -2 6 Q-12 5 -12 20', colors[a], 3);
	shape(c, 'M-18 7 Q-18 -6 15 -8 L4 -2 Q-8 -4 -18 7', '#fff5d1');
	star(c, 20, 2, 12, '#ffec61', 2);
	c.restore();
};
const shimmer = function(c: Pen, intensity: number, time: number) {
	if (intensity <= 0) return;
	c.save();
	c.globalAlpha *= clamp(intensity * 3);
	c.globalCompositeOperation = 'lighter';
	for (let j = 0; j < 32; j++) {
		const a = j * 2.4 + time * 5;
		const x = Math.sin(a) * (253 - 60 * intensity);
		const y = (j / 32) * 608 - 198 + (intensity - .4) * 464;
		star(c, x, y, 8 + 14 * Math.abs(Math.sin(j * 1.3 + time * 5)), j % 2 ? '#fff6a4' : '#ffbce6');
	}
	c.restore();
};
const shadow = function(c: Pen, x: number, y: number, w: number) {
	oval(c, x, y, w, w * .16, '#4f154c33');
	oval(c, x, y, w * .7, w * .09, '#4f154c40');
};
const serve = function(c: Pen, g: Game, hero: Hero) {
	const color = teas[g.tea].color;
	const pouring = g.pouring > 0;
	const tilt = Math.min(1, (1.58 - g.pouring) * 3, g.pouring * 3);
	const fill = pouring ? clamp((1.22 - g.pouring) * 1.25) : Number(g.full);
	const sip = Math.min(1, (2.2 - g.sipping) * 3, g.sipping * 3);
	place(c, 0, -47, .82);
	drawHero(c, { ...hero, pose: sip > .6 ? 'sip' : 'relax' }, function() {
		if (sip > .6) {
			place(c, 0, -13, 1, .14);
			cup(c, color, clamp(g.sipping - .5));
			c.restore();
		}
	});
	c.restore();
	place(c, 0, 180);
	cakeStand(c);
	c.restore();
	place(c, 185, 178, 1.15);
	mascot(c, g, g.pet, g.sipping ? 'sip' : 'idle');
	c.restore();
	oval(c, 0, 192, 90, 17, '#fff7d7', 4, '#da7d32');
	oval(c, 0, 192, 71, 11, '#f9b9be');
	if (sip <= .6) {
		place(c, 0, 153 - sip * 348, 1 - sip * .3);
		cup(c, color, g.sipping ? clamp(g.sipping - .5) : fill, g.time);
		c.restore();
	}
	const a = tilt * .66;
	const x = -173 + tilt * 53;
	const y = 99 - tilt * 123;
	if (tilt >= .98) {
		shape(c, 'M-3 19 Q4 43 1 131', '', 11, color);
		shape(c, 'M-5 26 Q0 51 -2 116', '', 3, '#ffdda2');
	}
	place(c, x, y, 1, a);
	pot(c, color);
	c.restore();
	if (g.full) star(c, -46, 119, 14 + 4 * Math.sin(g.time * 6));
};

const fight = function(c: Pen, g: Game, hero: Hero) {
	const b = g.battle;
	const { player, boss, size, scale, orbs, from, shot, target, home } = b.field(g.space);
	const won = b.phase === 'won';
	const swarming = b.phase === 'rush';
	const icing = b.ice > 2;
	const t = g.time;
	const recoil = b.impact * Math.sin(t * 42);
	const fly = won ? clamp(b.clock * .84) : 0;
	const villainX = boss.x + (fly * fly * 680 + recoil * 15) * size;
	const villainY = boss.y - fly * 590 * size;
	shadow(c, boss.x, boss.y + size * 272, 145 * size * (1 - fly));
	place(c, villainX, villainY, size * (1.09 - fly * .79), recoil * .2 + fly * 7);
	drawVillain(c, t, won ? 'defeat' : b.impact ? 'hurt' : b.phase === 'shield' && b.ice > 1.25 ? 'charge' : 'taunt', b.variant);
	c.restore();
	shadow(c, player.x, player.y + scale * 492, scale * 164);
	place(c, player.x, player.y, scale);
	drawHero(c, { ...hero, cast: b.cast, pose: b.phase === 'arrival' ? 'relax' : 'wand', magic: b.magic, happy: won, gaze: { x: 5, y: -2 } });
	shimmer(c, g.spell, t);
	c.restore();
	if (b.phase === 'shield') {
		place(c, boss.x, boss.y, size);
		oval(c, 0, 0, 201, 201, '#81c6fe25', 6, '#adffffa6');
		shape(c, 'M-126 -137 Q-78 -188 -13 -189', '', 8, '#ffffffba');
		c.restore();
		for (const orb of orbs) {
			place(c, orb.x, orb.y, size * (1 + Math.sin(orb.id + t * 6) * .06));
			oval(c, 0, 0, 44, 44, gloss(c, -42, 42, '#ff8eb7', '#df1665', '#8e2176'), 7, '#fff6b1');
			star(c, 0, 1, 28, '#ffed68', 1.5);
			oval(c, -18, -23, 8, 6, '#fff8f1');
			c.restore();
		}
	}
	if (icing || b.returning) {
		const u = b.returning ? b.returning.time / .46 : 0;
		const scoop = b.returning ? mix(b.returning.from, b.returning.to, u) : shot;
		scoop.y -= Math.sin(u * Math.PI) * 85 * size;
		place(c, scoop.x, scoop.y, size, t * 3);
		for (let i = 0; i < 6; i++) {
			c.rotate(Math.PI / 3);
			oval(c, 24, 0, 26, 16, '#fff3d1', 2, '#e984b5');
		}
		oval(c, 0, 0, 32, 32, '#ffa1bd', 4, '#fff6d6');
		heart(c, 0, 0, 22);
		c.restore();
	}
	if (b.stain) {
		place(c, target.x, target.y, scale);
		c.globalAlpha *= clamp(b.stain * 2);
		for (let i = 0; i < 10; i++) {
			oval(c, Math.sin(i * 5) * 77, Math.cos(i * 5) * 67 + 120 * (1 - b.stain) ** 2, 33, 35, i % 2 ? '#fffabf' : '#ffb3c4');
		}
		c.restore();
	}
	const group = g.save.friends;
	group.forEach(function(a, i) {
		const { x, y } = home(i);
		const order = swarming ? b.team.indexOf(a) : 0;
		const sprint = clamp((b.clock - order * .18) / .65, 0, 2);
		const progress = swarming && sprint < 2 ? Math.sin(sprint * Math.PI / 2) : 0;
		const point = mix({ x, y }, { x: boss.x, y: boss.y + 90 * scale }, progress);
		point.y -= Math.sin(sprint * Math.PI) * scale * (sprint > 1 ? 78 : a === 'bunny' ? 266 : 140) * Number(swarming);
		shadow(c, x, y, 90 * scale * (1 - progress));
		place(c, point.x, point.y, scale * (1.1 + progress * (order === 0 ? 1.08 : .57)), progress * (a === 'squirrel' ? 6.28 : .28));
		if (progress > 0) {
			c.save();
			c.globalAlpha *= progress;
			shape(c, 'M0 -168 L-245 -127 L-135 -98 L-295 -76 L0 -28Z', colors[a]);
			star(c, -100, -113, 37);
			c.restore();
		}
		mascot(c, g, a, progress ? 'leap' : won ? 'happy' : 'fierce');
		c.restore();
	});
	if (b.beam > 0 || b.impact) {
		const aim = b.impact ? boss : b.aim;
		const color = b.impact ? colors[b.lead] : b.returning ? '#51ffe3' : '#ff489b';
		const line = new Path2D();
		line.moveTo(from.x, from.y);
		line.lineTo(aim.x, aim.y);
		c.save();
		c.globalAlpha *= Math.max(b.impact, clamp(b.beam * 6));
		shape(c, line, '', 32 * size, color);
		shape(c, line, '', 14 * size, '#ffffef');
		star(c, from.x, from.y, 57 * size);
		star(c, aim.x, aim.y, (b.impact ? 167 : 85) * size);
		c.restore();
	}
	if (b.impact) {
		for (let i = 0; i < 8; i++) {
			const a = i * Math.PI / 4 + b.clock;
			const extent = (175 + Math.sin(b.clock * 16 + i) * 44) * size;
			place(c, boss.x + Math.cos(a) * extent, boss.y + Math.sin(a) * extent, size * b.impact, a);
			switch (b.lead) {
				case 'bunny': heart(c, 0, 0, 24); break;
				case 'squirrel':
					oval(c, 0, 0, 16, 21, '#f69f38', 4);
					oval(c, 0, -13, 20, 10, '#99373b', 4);
					shape(c, 'M0 -20 L3 -28', '', 5);
					break;
				case 'fox': shape(c, 'M-20 -8 Q0 0 39 -4 Q-8 46 -20 9Z', '#ffd042', 5, '#ff5d33'); break;
				case 'bear': star(c, 0, 0, 34, '#64fcff', 2); break;
			}
			c.restore();
		}
		place(c, boss.x, boss.y - size * 85, size * b.impact, -.15);
		c.font = '80px Lilita, sans-serif';
		c.textAlign = 'center';
		c.strokeStyle = '#7c1247';
		c.lineWidth = 14;
		c.strokeText('POW!', 0, 0);
		c.fillStyle = '#fff558';
		c.fillText('POW!', 0, 0);
		c.restore();
	}
};
export const drawStage = function(c: Pen, g: Game) {
	const { x, y, s } = g.layout;
	const hero: Hero = {
		time: g.time, style: g.style, motion: g.motion, pose: 'relax', happy: g.happy > 0,
		gaze: g.pointer.x < 0 ? { x: 0, y: 0 } : { x: (g.pointer.x - x) * .017, y: (g.pointer.y - y + 70 * s) * .019 },
		cast: 0, magic: 0, lift: g.pickup / .55,
	};
	for (let i = 0; i < 24; i++) {
		const px = (i * .618 % 1) * innerWidth + Math.sin(g.time + i) * 18;
		const py = (1 - (i * .35 + g.time * .039) % 1) * innerHeight;
		star(c, px, py, (3 + 3 * Math.sin(g.time * 1.9 + i)) * Math.min(1.5, s), '#fff8cef0');
	}
	if (g.scene === 'battle') return fight(c, g, hero);
	place(c, x, y, s);
	if (g.scene === 'title' || g.scene === 'dress') {
		shadow(c, 0, 495, 178);
		drawHero(c, { ...hero, pose: g.scene === 'title' ? 'wand' : 'relax' });
		shimmer(c, g.spell, g.time);
		const cast = g.scene === 'title' ? animals : g.save.friends;
		cast.forEach(function(a, i) {
			const dir = i % 2 ? 1 : -1;
			const px = (i < 2 ? 197 : 108) * dir;
			const py = 470 + (i < 2 ? 0 : 34);
			shadow(c, px, py, 70);
			place(c, px, py, .97);
			mascot(c, g, a, g.scene === 'title' && Math.sin(g.time + i * 2) > .78 ? 'happy' : 'idle');
			c.restore();
		});
	} else if (g.scene === 'tea') serve(c, g, hero);
	else if (g.scene === 'friends' && !g.hugging) {
		place(c, 0, 147);
		cakeStand(c);
		c.restore();
		shadow(c, 0, 145, 191);
		place(c, 0, 149 - 33 * Math.sin(clamp(g.happy / 1.25) * Math.PI), 2.1);
		mascot(c, g, g.pet, g.happy ? 'happy' : 'idle');
		c.restore();
	} else if (g.scene === 'friends') {
		drawHero(c, { ...hero, pose: 'hug' }, function() {
			const u = g.pickup / .55;
			place(c, 0, 176 + u * 88, 1 + u * .15, -.06 + Math.sin(g.time * 3) * .044);
			mascot(c, g, g.pet, g.happy > 1.3 ? 'happy' : 'snuggle');
			c.restore();
		});
	} else {
		drawHero(c, hero);
		shimmer(c, g.spell, g.time);
	}
	c.restore();
	if (g.scene === 'salon' && (g.guided || g.mode === 'pointer') && g.pointer.x >= 0) {
		place(c, g.pointer.x, g.pointer.y, clamp(s, .84, 1.8) * (g.drag ? 1.45 : 1.2));
		if (g.tool === 'brush') c.translate(-9, 13);
		else if (g.tool === 'cut') c.translate(0, 5);
		toolArt(c, g.tool);
		c.restore();
	}
};
