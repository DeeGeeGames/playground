import { type Art, type Pen, type Pose, cel, disc, drawStarbell, ease, halo, heart, label, ring, sprite, star, tau, tongue, unit } from './paint';
import { beat, enemyPhase, flightPose, turnFrame, type Frame } from './motion';
import { power, type Bullet, type Combat, type Enemy, type Point, type Strike } from './combat';
import { emitter } from './foes';
import { episodeAt } from './season';
import type { Effects } from './effects';

export const landscape = function (p: Pen, art: Art, episode: number, time: number, progress: number) {
	const bg = art('scene' + episode);
	p.drawImage(bg, -6 - progress * 120, -32 + 8 * Math.sin(time * 0.24), 1092, 615);
	p.fillStyle = episode === 2 ? '#29143756' : '#140e393d';
	p.fillRect(-8, -8, 976, 556);
	for (let i = 0; i < 59; i++) {
		const speed = (i % 5) * 26 + 30;
		const x = 994 - (i * 339.62 + speed * time) % 1020;
		const y = (123 * i) % 540 + Math.sin(i + time * 1.6) * 19;
		if (i % 6 === 0) {
			p.save();
			p.translate(x, y);
			p.rotate(time * 2 + i);
			p.fillStyle = episode === 3 ? '#bdeaff9c' : '#ffa8c390';
			p.beginPath();
			p.ellipse(0, 0, 5, 1.5 + Math.sin(i + time * 4), 0, 0, tau);
			p.fill();
			p.restore();
		} else {
			disc(p, x, y, 0.5 + (i % 4) * 0.42, '#fff6b875');
			if (i % 4 === 1) halo(p, x, y, 9 + 3 * Math.sin(i + time * 3.2), '#ffe78975');
		}
	}
};

const foreground = function (p: Pen, art: Art, t: number) {
	const img = art('hedge');
	p.save();
	p.globalAlpha = 0.92;
	for (let i = -1; i < 4; i++) {
		const x = i * 720 - (t * 119) % 1440;
		sprite(p, img, x + 360, 487, 721, 0, i % 2 ? -1 : 1);
	}
	p.restore();
};

const widths: Record<Enemy['kind'], number> = {
	bat: 87, bee: 79, knight: 117, flower: 84, ghost: 76,
	toad: 208, moth: 246, boar: 218, snake: 242, sticky: 270,
};

const foe = function (p: Pen, art: Art, e: Enemy, frame: Frame, still: boolean) {
	const { r, kind, hit, telegraph, boss } = e;
	const { x, y } = frame.at(e);
	const { pose, bank } = frame.gesture(e);
	const age = e.age - frame.lag;
	const phase = enemyPhase(e, age, pose, still);
	const tilt = still ? 0 : bank * (boss ? 0.055 : 0.14)
		+ Math.sin(age * (boss ? 3.1 : 6.4)) * (boss ? 0.023 : 0.049) * (1 - pose);
	halo(p, x, y, r * 1.55, boss ? '#180323cc' : '#09031f9e');
	p.save();
	if (!still && !boss && hit > 0.06) p.filter = 'brightness(1.22)';
	cel(p, art, kind, phase, x, y, widths[kind], tilt);
	p.restore();
	if (telegraph > 0) {
		const radius = telegraph * (boss ? 37 : 21);
		// Carry the charge from the moving mouth to the fixed launch point.
		const origin = emitter(e, { x, y });
		const follow = 1 - ease((telegraph - 0.52) / 0.44);
		const dx = kind === 'snake' ? -64 : kind === 'sticky' ? -10 : origin.x - x;
		const dy = kind === 'snake' ? 29 - 89 * phase : kind === 'sticky' ? -50 : origin.y - y;
		const tx = origin.x + (x + dx - origin.x) * follow;
		const ty = origin.y + (y + dy - origin.y) * follow;
		halo(p, tx, ty, radius + 8, '#ff1f31');
		star(p, tx, ty, radius * 0.7, '#fffce6', '#dc1446', age * 4, 4);
	}
};

const projectile = function (p: Pen, b: Bullet, frame: Frame, wand: Point | null = null) {
	const { r, kind } = b;
	const { x, y } = frame.shot(b, wand);
	const age = b.age - frame.lag;
	if (b.friendly) {
		const tone = kind === 'mirror' || kind === 'comet' ? '#54faff' : kind === 'firefly' ? '#ffe765' : '#ff90d0';
		p.save();
		p.translate(x, y);
		p.rotate(Math.atan2(b.vy, b.vx));
		const length = Math.min(age * 780, r * 5.5);
		const grad = p.createLinearGradient(-length - 1, 0, 0, 0);
		grad.addColorStop(0, tone + '00');
		grad.addColorStop(0.8, tone);
		grad.addColorStop(1, '#ffffff');
		p.fillStyle = grad;
		p.beginPath();
		p.moveTo(0, -r * 0.8);
		p.lineTo(-length, 0);
		p.lineTo(0, r * 0.8);
		p.fill();
		if (kind === 'petal') {
			p.fillStyle = '#ffbbec';
			p.beginPath();
			p.ellipse(0, 0, 8, 4, age * 4, 0, tau);
			p.fill();
		} else {
			star(p, 0, 0, r * 1.16, '#fffef0', tone, age * 6, kind === 'ribbon' ? 4 : 5);
		}
		p.restore();
		return;
	}
	halo(p, x, y, r * 2.15, '#ff134bba');
	if (kind === 'thorn') {
		star(p, x, y, r * 1.55, '#fb1537', '#36082b', age * 3, 6);
		star(p, x, y, r * 0.8, '#fffeda', '', age * 3, 6);
		return;
	}
	disc(p, x, y, r + 2, '#39062b');
	disc(p, x, y, r, kind === 'orb' ? '#ff186c' : '#fa2431');
	disc(p, x, y, r * 0.66, kind === 'bubble' ? '#b51b75' : '#ffdc55');
	ring(p, x, y, r - 0.7, '#ffadb2', 1.5);
	disc(p, x - 0.28 * r, y - 0.36 * r, 0.29 * r, '#fffde6');
};

const danger = function (p: Pen, s: Strike, frame: Frame) {
	const { x, y, endX, endY, r, kind, live } = s;
	const progress = frame.progress(s);
	if (live && kind === 'charge') return;
	const tx = x + (endX - x) * (live ? progress : 1);
	const ty = y + (endY - y) * (live ? progress : 1);
	if (live && kind === 'tongue') {
		// Bridge the mouth to the locked attack line inside the boss's body.
		tongue(p, x + 31, y - 4, x, y, r);
		tongue(p, x, y, tx, ty, r);
		return;
	}
	p.save();
	p.translate(x, y);
	p.rotate(Math.atan2(ty - y, tx - x));
	const length = Math.hypot(ty - y, tx - x);
	if (live) {
		const g = p.createLinearGradient(0, -r, 0, r);
		g.addColorStop(0, '#ff1b6a');
		g.addColorStop(0.32, '#ffcafa');
		g.addColorStop(0.5, '#ffffff');
		g.addColorStop(0.68, '#ffcafa');
		g.addColorStop(1, '#ff1b6a');
		p.fillStyle = g;
		p.fillRect(0, -r, length, r * 2);
	} else {
		p.globalAlpha = 0.18 + progress * 0.36;
		p.fillStyle = '#ff002e';
		p.fillRect(0, -r, length, r * 2);
		p.globalAlpha = 1;
		p.lineWidth = 2;
		p.strokeStyle = '#ffb8a1';
		p.setLineDash([13, 7]);
		p.lineDashOffset = -progress * 100;
		p.strokeRect(0, -r, length, r * 2);
		p.fillStyle = '#fff5a6';
		p.fillRect(0, -1.5, length * progress, 3);
	}
	p.restore();
};

const princess = function (p: Pen, art: Art, c: Combat, fx: Effects, frame: Frame, still: boolean) {
	const { time: t, steering } = frame;
	const { safe, dash, cast } = c.hero;
	const { x, y } = frame.at(c.hero);
	if (c.fairy) {
		const fairy = frame.at(c.fairy);
		cel(p, art, 'fairy', still ? 0.4 : beat(t * 4), fairy.x, fairy.y, 52, 0, -1);
	}
	const spin = dash > 0;
	const radius = c.upgrades.includes('ballet') ? 82 : 58;
	const bob = still || spin ? 0 : Math.sin(t * 4.8) * 2.2;
	const hurt = fx.recoil();
	const bank = spin || still ? 0 : steering.bank * 0.098 + Math.sin(t * 4.8 + 0.65) * 0.021 - 0.06 * hurt;
	const pose: Pose = spin ? { strip: 'turn', phase: turnFrame(dash) / 11 }
		: hurt > 0 ? { strip: 'recoil', phase: ease(hurt) } : flightPose(steering, t, still);
	halo(p, x, y, 69, safe > 0 ? '#b2f8ffdc' : '#ffb2db96');
	if (spin || safe > 0) {
		ring(p, x, y, spin ? radius : 45, '#8affffd0', 2.5);
		for (let i = 0; i < 8; i++) {
			const a = i * tau / 8 + t * (spin ? 17 : 4);
			star(p, x + Math.cos(a) * (spin ? radius : 45), y + Math.sin(a) * (spin ? radius : 45), 6, '#fffeef', '', a, 4);
		}
	}
	if (!still) {
		for (let i = 0; i < 15; i++) {
			const phase = (i / 15 + t * 1.68) % 1;
			star(p, x - 22 - phase * 72, y + Math.sin(i * 4.3 + phase * 3) * 14 + phase * 21,
				(1 - phase) * 5.3, i % 2 === 0 ? '#fffbbb' : '#ff95d8', '', phase, 4);
		}
	}
	const tip = drawStarbell(p, art, pose, x, y + bob, bank);
	if (tip) {
		halo(p, tip.x, tip.y, (cast * 85 + 14) * power(c), '#fff284');
		star(p, tip.x, tip.y, (6 + cast * 44) * power(c), '#fffce0', '', t * 2.5, 4);
	}
	disc(p, x, y, 5, '#601155');
	disc(p, x, y, 3.9, '#ffdf90');
	disc(p, x, y, 2.5, '#ff407f');
	disc(p, x - 0.8, y - 1, 1.2, '#fff');
	return tip;
};

const bar = function (p: Pen, x: number, y: number, w: number, ratio: number, color: string) {
	p.lineCap = 'round';
	for (const [width, line, fraction] of [[12, '#271437', 1], [9, '#806084', 1], [7, color, unit(ratio)]] as const) {
		p.beginPath();
		p.moveTo(x, y);
		p.lineTo(x + w * fraction, y);
		p.lineWidth = width;
		p.strokeStyle = line;
		p.stroke();
	}
};

const brambles = function (p: Pen, art: Art, c: Combat) {
	const b = c.bloom;
	if (!b) return;
	const { x, y, radius, age, delay } = b;
	const ready = age >= delay;
	const ratio = unit(age / delay);
	disc(p, x, y, radius, ready ? '#a00e53be' : '#73043166');
	ring(p, x, y, radius, '#ff4d76', 3);
	ring(p, x, y, radius, '#ffefab', 3, ratio);
	for (let i = 0; i < 12; i++) {
		const a = i * tau / 12;
		star(p, x + Math.cos(a) * radius, y + Math.sin(a) * radius, 4 + ratio * 5, '#ff4764', '#5e0e3f', a, 4);
	}
	if (ready) cel(p, art, 'flower', ease((age - delay) * 5), x, y, 129);
	else label(p, 'Move!', x, y > 124 ? y - 69 : y + 69, 19, '#fffac4');
};

const hud = function (p: Pen, c: Combat, rushTime: number | null) {
	const h = c.hero;
	const episode = episodeAt(c.episode);
	const wash = p.createLinearGradient(0, 0, 0, 77);
	wash.addColorStop(0, '#130c31e0');
	wash.addColorStop(1, '#130c3100');
	p.fillStyle = wash;
	p.fillRect(0, 0, 960, 77);
	for (let i = 0; i < h.maxHp; i++) heart(p, 27 + i * 23, 22, 10.5, h.hp > i);
	label(p, 'Wand ' + Math.round(100 * power(c)) + '%', 17, 46, 14, '#fff0b8', 'left');
	for (let i = 0; i < 3; i++) star(p, 109 + i * 10, 46, 5, h.mend > i ? '#74faff' : '#704f85', '#342348', 0, 4);
	const ready = h.cooldown <= 0.0001;
	label(p, 'Twirl', 157, 20, 15, ready ? '#afffff' : '#ffeaff', 'left');
	bar(p, 161, 42, 61, 1 - h.cooldown / h.recharge, '#65f4fa');
	label(p, h.charge >= 100 ? 'Burst!' : 'Burst', 250, 20, 15, '#ffe5a2', 'left');
	bar(p, 254, 42, 86, h.charge / 100, '#ffcd54');
	if (rushTime === null) label(p, '♫ ' + c.notes + '/3', 702, 25, 17, '#a4f7ff');
	if (c.boss) {
		label(p, episode.villain, 518, 20, 17);
		bar(p, 400, 42, 236, c.boss.hp / c.boss.maxHp, '#ff417b');
	} else {
		label(p, episode.place, 518, 20, 16);
		bar(p, 411, 42, 214, c.progress, '#f0a6ff');
		star(p, 411 + c.progress * 214, 42, 8, '#ffef91', '#8b3e48');
	}
	label(p, rushTime === null ? c.score.toLocaleString('en-US') : rushTime.toFixed(1) + ' s', 878, 23, 23, '#fff5c7', 'right');
	if (c.chain > 1) label(p, c.chain + ' chain', 879, 46, 15, '#ffc5eb', 'right');
	if (c.boss && c.boss.age < 2.2) {
		p.save();
		p.globalAlpha = unit((2.2 - c.boss.age) * 3);
		label(p, episode.warning, 480, 89, 21, '#fff2ad');
		p.restore();
	}
};

export const drawGame = function (p: Pen, art: Art, c: Combat, fx: Effects, frame: Frame, reduced: boolean, rushTime: number | null, compact: boolean) {
	p.save();
	fx.shake(p);
	const t = reduced ? 0 : frame.time;
	landscape(p, art, c.episode, t, c.progress);
	foreground(p, art, t);
	brambles(p, art, c);
	for (const e of c.enemies) foe(p, art, e, frame, reduced);
	for (const s of c.strikes) danger(p, s, frame);
	for (const item of c.pickups) {
		const { x, y } = frame.at(item);
		halo(p, x, y, 23, item.kind === 'heart' ? '#ff5cb8' : '#ffb830');
		if (item.kind === 'note') {
			halo(p, x, y, 26, '#2eefff');
			label(p, '♫', x, y, 30, '#8bfcff');
		} else if (item.kind === 'heart') heart(p, x, y, 12);
		else {
			star(p, x, y, 11, '#ffcd37', '#8c4114', 0.24 * Math.sin(t * 6));
			star(p, x - 1, y - 1, 7, '#fff4b5', '');
		}
	}
	const wand = princess(p, art, c, fx, frame, reduced);
	for (const b of c.bullets) if (b.friendly) projectile(p, b, frame, wand);
	fx.draw(p);
	for (const b of c.bullets) if (!b.friendly) projectile(p, b, frame);
	p.restore();
	if (!compact) hud(p, c, rushTime);
};
