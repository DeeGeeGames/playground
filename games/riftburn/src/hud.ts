import { html, render } from 'lit-html';
import { bossBeam } from './encounter';
import { cost, district, duration, need, output, type Run } from './model';
import { label, type Action, type Device } from './input';
import { coral, cyan, gold, ink, line, slant, text, title, white, type Art, type Brush } from './paint';

const meter = function (c: Brush, x: number, y: number, w: number, h: number, ratio: number, color: string) {
	slant(c, '#302845', x, y, w, h);
	if (ratio <= 0) return;
	const len = w * Math.min(1, ratio);
	slant(c, color, x, y, len, h);
	slant(c, '#fff6', x + h * 0.2, y, len, h * 0.16);
	slant(c, white, x + len - 3, y, 3, h);
};

const controls: [Action, string][] = [
	['jump', 'Jump ×2'],
	['fly', 'Fly'],
	['dash', 'Dash'],
	['melee', 'Combo'],
	['beam', 'Beam'],
	['charge', 'Power up'],
	['shield', 'Shield'],
	['burn', 'Burn'],
];
export const status = function (s: Run, device: Device) {
	const p = s.p;
	const b = s.boss;
	const key = function (a: Action) {
		return label(device, a).toUpperCase();
	};
	if (p.fall || p.down) return 'POWER BREAK';
	if (!p.powered) return key('charge') + '   HOLD TO REIGNITE';
	if (!p.burn && p.energy < 21 && b && b.tell && bossBeam(b)) return 'LOW POWER   /   EVADE THE BEAM';
	if (s.clash && p.life <= cost(s) && !p.burn) return 'HOLD OR DODGE';
	if (s.clash && p.burn) return 'OVERBURN   /   HOLD THE BEAM';
	if (s.clash) return (device === 'touch' ? '' : key('burn') + '   ') + 'BURN ' + cost(s) + ' LIFE TO PUSH BACK';
	if (b && b.tell && bossBeam(b)) return key('beam') + '   MEET THE BEAM';
	if (p.energy < 21 && !p.charge)
		return p.lock ? 'RELEASE ' + key('charge') + ' THEN HOLD AGAIN' : 'LOW POWER   /   HOLD ' + key('charge');
	if (p.charge) return 'CHARGING   /   RELEASE TO BURST';
	if (p.burn) return 'OVERBURN   ' + p.burn.toFixed(1);
	if (s.time < 2.2) return '0' + (s.stage + 1) + '   /   ' + district(s).name.toUpperCase();
	if (s.stage === 0 && s.time < 7) return 'HOLD ' + key('melee') + ' TO COMBO   /   ' + key('beam') + ' TO FIRE';
	if (s.stage === 0 && s.time < 12 && p.energy < 75 && !p.lock) return 'HOLD ' + key('charge') + ' TO RESTORE POWER';
	if (s.stage === 0 && s.time < 12)
		return p.flight ? key('melee') + '   AERIAL COMBOS REFILL POWER' : key('fly') + '   TAKE FLIGHT   /   COMBOS REFILL POWER';
	return '';
};
export const clock = function (s: Run) {
	const seconds = Math.max(0, Math.ceil(duration - s.time));
	return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};
export const hud = function (c: Brush, art: Art, s: Run, device: Device) {
	const p = s.p;
	const warn = p.energy < 21;
	const out = Math.round(output(s) * 100);
	slant(c, ink, 22, 22, 420, 78);
	slant(c, ink, 23, 101, 316, 20);
	meter(c, 116, 32, 309, 25, p.life / p.max, p.life <= p.max * 0.3 ? coral : gold);
	meter(c, 108, 65, 286, 21, p.energy / 100, warn ? coral : cyan);
	meter(c, 94, 107, 231, 7, s.xp / need(s), gold);
	c.save();
	c.beginPath();
	c.moveTo(43, 19);
	c.lineTo(129, 19);
	c.lineTo(105, 102);
	c.lineTo(19, 102);
	c.closePath();
	c.clip();
	c.drawImage(art.cover, 835, 40, 340, 335, 18, 19, 111, 105);
	c.restore();
	line(c, white, 3, 129, 19, 105, 102);
	text(c, 'LV ' + s.level, 37, 111, 21, white);
	for (const [str, x, y] of [
		['LIFE   ' + p.life + ' / ' + p.max, 136, 44],
		['POWER   ' + Math.floor(p.energy), 126, 74],
	] as const) {
		c.lineWidth = 4;
		c.strokeStyle = ink;
		c.font = '700 21px Head';
		c.textAlign = 'left';
		c.textBaseline = 'middle';
		c.strokeText(str, x, y);
		text(c, str, x, y, 21);
	}
	slant(c, ink, 337, 94, 115, 29);
	text(c, out + '%   ATK', 397, 108, 21, p.burn ? gold : cyan, 'center');
	slant(c, ink, 1016, 22, 175, 66);
	title(c, String(s.score).padStart(6, '0'), 1113, 42, 35, white, 'center');
	text(c, s.kills + '  DEFEATED', 1106, 72, 18, gold, 'center');
	slant(c, ink, 539, 19, 190, 60);
	title(c, s.boss ? 'GUARDIAN' : clock(s), 640, 40, 34, s.boss ? coral : white, 'center');
	text(c, 'DISTRICT  0' + (s.stage + 1) + '  /  03', 635, 67, 18, gold, 'center');
	if (s.boss) {
		slant(c, ink, 461, 85, 352, 42);
		text(c, district(s).title.toUpperCase(), 640, 97, 20, white, 'center');
		meter(c, 470, 110, 334, 10, s.boss.hp / s.boss.max, coral);
	}
	if (s.hits >= 5) {
		title(c, s.hits + ' HITS', 39, 162, 43, s.hits >= 25 ? gold : white);
		meter(c, 35, 187, 98, 4, s.chain / 1.35, gold);
	}
	const notice = status(s, device);
	if (notice) {
		const top = s.boss ? 139 : 98;
		slant(c, '#0a091ee0', 442, top, 389, 39);
		title(c, notice, 640, top + 18, 25, warn || p.burn || s.clash ? gold : white, 'center', 365);
		if (s.clash) meter(c, 477, top + 41, 326, 9, s.clash, cyan);
	}
	if (device === 'touch') return;
	c.fillStyle = '#0a091deb';
	c.fillRect(0, 643, 1280, 77);
	for (const [j, [a, desc]] of controls.entries()) {
		const x = 29 + 154 * j + (j >= 1 ? 20 : 0);
		const fill = a === 'burn' ? coral : a === 'charge' || a === 'beam' ? cyan : white;
		const key = label(device, a).toUpperCase();
		const w = Math.max(32, key.length * 11 + 9);
		slant(c, fill, x, 668, w, 30);
		text(c, key, x + w / 2 + 4, 682, 20, ink, 'center');
		text(c, desc.toUpperCase() + (a === 'burn' ? ' −' + cost(s) : ''), x + w + 13, 682, 23);
	}
};

export const compactHud = function (el: HTMLElement, s: Run) {
	const p = s.p;
	const time = s.boss ? 'Guardian' : clock(s);
	const message = status(s, 'touch');
	const progress = s.clash ? Math.round(100 * s.clash) + '% clash' : s.xp + ' / ' + need(s) + ' XP';
	const name = s.boss
		? district(s).title + '  ' + Math.ceil((100 * s.boss.hp) / s.boss.max) + '%'
		: 'Burn costs ' + cost(s) + ' life';
	render(
		html`<header>
				<h3>0${s.stage + 1} / ${district(s).name}</h3>
				<p>Life <meter min="0" max=${p.max} value=${p.life}></meter> ${p.life}</p>
				<p>Power <meter class="power" min="0" max="100" value=${p.energy}></meter> ${Math.floor(p.energy)}</p>
				<p>Level ${s.level}<b>ATK ${Math.round(output(s) * 100)}%</b> ${time}</p>
			</header>
			<section>
				<p>${s.kills} defeated <b>${s.score} pts</b> ${progress}</p>
				<h3>${name}</h3>
				<strong>${message}</strong>
			</section>`,
		el,
	);
};
