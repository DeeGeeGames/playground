import { html, render } from 'lit-html';
import { digits, missionAt, points, names, type Line } from './campaign';
import { multiplier, wingAt, type Flight, type Effect, type Point, type Shot } from './flight';
import { craft } from './waves';
import { drawSky } from './sky';
import type { Device } from './input';

type Brush = CanvasRenderingContext2D;
type Frame = [number, number, number, number];
export const fleet: Frame[] = [
	[45, 92, 412, 235], [626, 7, 292, 351], [1060, 120, 430, 189],
	[46, 429, 405, 200], [534, 402, 462, 245], [1080, 375, 396, 295],
	[96, 710, 304, 276], [495, 731, 501, 233], [1039, 730, 468, 215],
];
export const guardians: Frame[] = [
	[19, 6, 704, 314], [760, 5, 773, 318], [8, 324, 719, 324],
	[760, 334, 772, 302], [7, 657, 722, 355], [743, 640, 788, 383],
];

const load = async function (name: string) {
	const img = new Image();
	img.src = './' + name + '.webp';
	await img.decode();
	return img;
};
const atlas = async function (name: string, frames: Frame[]) {
	const source = await load(name);
	return frames.map(function (frame) {
		const tile = document.createElement('canvas');
		tile.width = frame[2];
		tile.height = frame[3];
		const c = tile.getContext('2d');
		if (!c) throw new Error('Missing sprite canvas');
		c.drawImage(source, ...frame, 0, 0, tile.width, tile.height);
		const flash = document.createElement('canvas');
		flash.width = tile.width;
		flash.height = tile.height;
		const white = flash.getContext('2d');
		if (!white) throw new Error('Missing effect canvas');
		white.drawImage(tile, 0, 0);
		white.globalCompositeOperation = 'source-atop';
		white.fillStyle = '#fff1c5';
		white.fillRect(0, 0, flash.width, flash.height);
		return { tile, flash };
	});
};
export const loadArt = async function () {
	const [planes, bosses, crew] = await Promise.all([atlas('fleet', fleet), atlas('guardians', guardians), load('crew')]);
	const skies = new Map<number, HTMLImageElement>();
	return {
		planes, bosses, crew,
		async sky(level: number) {
			const sky = skies.get(level) ?? await load('sky-' + level);
			skies.set(level, sky);
			return sky;
		},
	};
};
type Art = Awaited<ReturnType<typeof loadArt>>;

const tau = Math.PI * 2;
const circle = function (c: Brush, x: number, y: number, r: number, ink: string, border = 0) {
	c.beginPath();
	c.arc(x, y, r, 0, tau);
	if (border) { c.lineWidth = border; c.strokeStyle = ink; c.stroke(); }
	else { c.fillStyle = ink; c.fill(); }
};

const jet = function (c: Brush, x: number, y: number, size: number, time: number, enemy: boolean) {
	c.save();
	c.translate(x, y);
	c.scale((enemy ? -1 : 1) * (1 + 0.16 * Math.sin(time * 68)), 1);
	const trail = c.createLinearGradient(-size, 0, 0, 0);
	trail.addColorStop(0, '#ffffff00');
	trail.addColorStop(0.67, enemy ? '#ff327fac' : '#49daffbb');
	trail.addColorStop(1, '#fff');
	c.fillStyle = trail;
	c.beginPath();
	c.moveTo(0, -size * 0.095);
	c.lineTo(-size, 0);
	c.lineTo(0, size * 0.095);
	c.fill();
	c.restore();
};

const sprite = function (c: Brush, tile: Art['planes'][number] | undefined, point: Point, width: number, angle = 0, flip = false, flash = false) {
	if (!tile) return;
	const height = width * tile.tile.height / tile.tile.width;
	c.save();
	c.translate(point.x, point.y);
	c.rotate(angle);
	if (flip) c.scale(-1, 1);
	c.drawImage(tile.tile, -width / 2, -height / 2, width, height);
	if (flash) {
		c.globalAlpha *= width > 160 ? 0.24 : 0.48;
		c.drawImage(tile.flash, -width / 2, -height / 2, width, height);
	}
	c.restore();
};

const caption = function (c: Brush, words: string, x: number, y: number, size: number, color = '#fff', align: CanvasTextAlign = 'left') {
	c.font = '700 ' + size + 'px Condensed, sans-serif';
	c.textAlign = align;
	c.fillStyle = color;
	c.fillText(words, x, y);
};

const pilot = function (c: Brush, f: Flight, art: Art, exit: number) {
	const x = f.pilot.x + exit;
	const y = f.pilot.y;
	if (f.loadout.wing) {
		const wing = wingAt(f);
		wing.x += exit;
		jet(c, wing.x - 15, wing.y + 3, 46, f.time, false);
		sprite(c, art.planes[2], wing, 43, f.roll * 0.28, true);
	}
	c.save();
	c.translate(x, y);
	c.rotate(f.roll * 0.26);
	if (f.immunity > 0 && f.time * 9 % 1 < 0.5) c.globalAlpha = 0.51;
	for (const n of [-3, 7]) jet(c, -30, n, 83, f.time + n, false);
	sprite(c, art.planes[0], { x: 0, y: 0 }, 69, 0, true);
	if (f.gun > 0.064 && !f.shield) {
		circle(c, 36, 4, 10, '#ffb3237a');
		circle(c, 36, 4, 5, '#fff5c6');
	}
	c.restore();
	if (f.shield) {
		const glow = c.createRadialGradient(x, y, 28, x, y, 70);
		glow.addColorStop(0, '#61fcff05');
		glow.addColorStop(0.86, '#00ffff44');
		glow.addColorStop(1, '#99ffffac');
		c.fillStyle = glow;
		c.beginPath();
		c.arc(x, y, 70, 0, tau);
		c.fill();
		circle(c, x, y, 70, '#eaffff', 2);
		circle(c, x, y, 74, '#47ebff', 1.2);
		for (let n = 0; n < f.stored; n++) {
			const a = f.time * 5 + tau * n / f.stored;
			circle(c, x + 57 * Math.cos(a), y + 57 * Math.sin(a), 5, '#fff078');
		}
	}
	if (f.cell < 1) {
		c.fillStyle = '#04142ecf';
		c.fillRect(x - 21, y + 24, 42, 6);
		c.fillStyle = f.cell < 0.18 || f.exhausted ? '#ff785d' : '#5afaff';
		c.fillRect(x - 20, y + 25, f.cell * 40, 4);
	}
};

const hazards = function (c: Brush, f: Flight) {
	for (const b of f.beams) {
		c.save();
		c.translate(b.x, b.y);
		if (b.vertical) c.rotate(-Math.PI / 2);
		const x = b.vertical ? -540 : -b.x;
		const firing = b.delay <= 0;
		const r = firing ? 17 + Math.cos(f.time * 57) * 2 : 2 + 12 * Math.max(0, 1 - b.delay);
		c.fillStyle = firing ? '#ff164d' : '#db002f6b';
		c.fillRect(x, -r, -x, r * 2);
		if (!firing) c.setLineDash([11, 6]);
		c.beginPath();
		c.moveTo(x, 0);
		c.lineTo(0, 0);
		c.strokeStyle = firing ? '#fff9cd' : '#ffe5ae';
		c.lineWidth = firing ? 15 : 2;
		c.stroke();
		if (!firing) {
			c.fillStyle = '#d01238';
			c.fillRect(x + 22, -13, 24, 26);
			caption(c, '!', x + 34, 8, 23, '#fff', 'center');
		}
		c.restore();
	}
};

// Keep a short history in world coordinates so homing missiles draw curved wakes.
const wakes = new WeakMap<Shot, (Point & { age: number })[]>();
const contrail = function (c: Brush, s: Shot) {
	const path = wakes.get(s) ?? [];
	if (!path.length) wakes.set(s, path);
	if (s.age === path.at(-1)?.age) return;
	path.push({ x: s.x, y: s.y, age: s.age });
	while (path[0] && s.age - path[0].age > 0.21) path.shift();
	c.save();
	c.lineCap = 'round';
	for (let i = 1; i < path.length; i++) {
		const a = path[i - 1];
		const b = path[i];
		if (!a || !b) continue;
		const strength = 1 - (s.age - a.age) / 0.22;
		c.strokeStyle = '#daffff';
		c.lineWidth = strength * 4.2;
		c.globalAlpha = strength * 0.72;
		c.beginPath();
		c.moveTo(a.x, a.y);
		c.lineTo(b.x, b.y);
		c.stroke();
	}
	c.restore();
};

const projectiles = function (c: Brush, f: Flight) {
	for (const s of f.shots) {
		if (s.kind === 'plasma') {
			circle(c, s.x, s.y, 12, '#ff1d8375');
			circle(c, s.x, s.y, 8, '#7c084d');
			circle(c, s.x, s.y, 6.5, '#ff1886');
			circle(c, s.x, s.y, 3.7, '#fff');
			continue;
		}
		if (s.kind === 'missile') contrail(c, s);
		c.save();
		c.translate(s.x, s.y);
		c.rotate(Math.atan2(s.vy, s.vx));
		const missile = s.kind === 'missile';
		const length = missile ? 31 : 34;
		const color = missile ? '#46fbff' : s.kind === 'guided' ? '#aef8ff' : '#ffe26c';
		c.fillStyle = missile ? '#00fff875' : '#ff801088';
		c.fillRect(-length, -3.3, length, 6.6);
		c.fillStyle = color;
		c.fillRect(-length * 0.6, -2, length * 0.6, 4);
		c.fillStyle = '#fff';
		c.fillRect(-13, -1.3, 14, 2.6);
		if (missile) {
			c.fillStyle = '#092549';
			c.fillRect(-12, -4, 14, 8);
			c.fillStyle = '#ffed92';
			c.fillRect(-9, -2, 14, 4);
		}
		c.restore();
	}
};

const scene = function (c: Brush, f: Flight, art: Art, elapsed: number) {
	if (f.duration - f.time < 2.4 && f.duration - f.time > 0) {
		c.fillStyle = '#720a2cd9';
		c.fillRect(0, 222, 960, 84);
		caption(c, 'W A R N I N G', 480, 247, 20, '#ffdc89', 'center');
		caption(c, missionAt(f.level).boss.toUpperCase(), 480, 289, 45, '#fff', 'center');
	}
	hazards(c, f);
	for (const e of f.enemies) {
		const boss = e.kind === 'boss';
		const image = e.kind === 'boss' ? art.bosses[f.level] : art.planes[craft[e.kind].frame];
		if (!boss && e.kind !== 'mine') jet(c, e.x + e.width * 0.41, e.y, e.width * 0.58, f.time, true);
		if (boss && f.level !== 3) {
			const nozzle = f.level === 4 ? 0.36 : 0.47;
			for (const side of [-1, 1]) jet(c, e.x + e.width * nozzle, e.y + side * 14, 116, f.time + side, true);
		}
		sprite(c, image, e, e.width, e.kind === 'mine' ? e.age * 1.3 : 0, false, e.flash > 0);
		if (!boss && e.max > 10 && e.hp < e.max) {
			c.fillStyle = '#32223d';
			c.fillRect(e.x - 21, e.y - 33, 42, 5);
			c.fillStyle = '#ffbd68';
			c.fillRect(e.x - 20, e.y - 32, 40 * e.hp / e.max, 3);
		}
	}
	for (const pod of f.pods) {
		circle(c, pod.x, pod.y, 41 + 3 * Math.sin(f.time * 6), '#a6ffde', 2);
		sprite(c, art.planes[1], pod, 49);
		c.fillStyle = '#064747';
		c.fillRect(pod.x - 18, pod.y + 7, 36, 19);
		caption(c, 'SOS', pod.x, pod.y + 22, 17, '#78ffd5', 'center');
	}
	if (f.state !== 'down') pilot(c, f, art, f.state === 'clear' ? 580 * elapsed ** 3 : 0);
	if (f.state === 'flying') projectiles(c, f);
};

const bar = function (c: Brush, x: number, y: number, width: number, height: number, color: string, fraction: number) {
	c.fillStyle = '#08172fda';
	c.fillRect(x, y, width, height);
	c.fillStyle = color;
	c.fillRect(x + 1, y + 1, (width - 2) * fraction, height - 2);
};

const radio = function (f: Flight, device: Device): Line | undefined {
	const lines = missionAt(f.level).radio;
	const t = f.time;
	if (f.rush || f.boss) return;
	if (!f.level) {
		if (t < 4) return [1, 'Move to line up your guns. They fire automatically.'];
		if (t < 9.8) {
			const hold = { keys: 'Space', mouse: 'click', pad: 'A', touch: 'FIELD' };
			return [1, 'Hold ' + hold[device] + ' to catch pink shots. Release to fire!'];
		}
		if (t < 17) return lines[1];
		if (t > 21 && t < 26) return [0, 'My field won’t stop a collision. Keep clear of their hulls.'];
	} else {
		if (t < 5.8) return lines[0];
		if (t > 33 && t < 39) return lines[1];
	}
	if (f.duration - t < 10 && f.duration - t > 4) return lines[2];
	return undefined;
};

const instruments = function (f: Flight, device: Device) {
	const m = missionAt(f.level);
	const line = radio(f, device);
	const boss = f.boss;
	return html`<div class="gauges">
		<div class="readout"><h3>${digits(f.level + 1)} &nbsp; ${m.name}</h3><b>${points(f.score)}</b></div>
		<div class="readout">
			<div class="face"></div>
			<div class="meters">
				<div>Armor &nbsp; ${f.armor} / ${f.maxArmor}</div>
				<meter min="0" max="1" value=${f.armor / f.maxArmor}></meter>
				<div>${f.exhausted ? 'Release' : 'Field'}</div>
				<meter class="energy" min="0" max="1" value=${f.cell}></meter>
			</div>
			<div class="stats">
				<div>×${multiplier(f)} &nbsp; ${f.chain} chain</div>
				${f.rush ? 'Boss rush' : [0, 1, 2].map(i => f.rescued & (1 << i) ? '◆ ' : '◇ ')}
			</div>
		</div>
		<meter class=${boss ? 'danger' : ''} min="0" max="1" value=${boss ? boss.hp / boss.max : f.time / f.duration}></meter>
	</div>
	<div class="transmission">
		${line ? html`<div class="face face-${line[0]}"></div>
			<div><h3>${names[line[0]]}</h3>${line[1]}</div>`
			: html`<h3>${boss ? m.boss + '   /   Phase ' + (boss.phase + 1) : m.boss + '   /   ' + Math.ceil(f.duration - f.time) + 's'}</h3>`}
	</div>`;
};

const hud = function (c: Brush, f: Flight, art: Art, device: Device) {
	const mission = missionAt(f.level);
	const shade = c.createLinearGradient(0, 0, 0, 70);
	shade.addColorStop(0, '#061737d9');
	shade.addColorStop(1, '#06173700');
	c.fillStyle = shade;
	c.fillRect(0, 0, 960, 70);
	c.drawImage(art.crew, 0, 0, 318, 318, 12, 9, 42, 42);
	caption(c, 'KIT', 63, 24, 17);
	const segment = 147 / f.maxArmor;
	for (let i = 0; i < f.maxArmor; i++) {
		bar(c, 95 + i * segment, 12, segment - 1, 13, f.armor <= 2 ? '#ff655d' : '#ffce4f', i < f.armor ? 1 : 0);
	}
	caption(c, f.exhausted ? 'RELEASE' : 'FIELD', 63, 45, 15, '#97ffff');
	bar(c, 120, 34, 122, 10, '#59f3ff', f.cell);
	const boss = f.boss;
	if (boss) {
		caption(c, mission.boss.toUpperCase() + '   /   ' + (boss.phase + 1), 480, 24, 20, '#fff', 'center');
		bar(c, 306, 32, 348, 11, '#ff516b', Math.max(0, boss.hp / boss.max));
	} else {
		caption(c, digits(f.level + 1) + '    ' + mission.name.toUpperCase(), 480, 24, 18, '#fff', 'center');
		bar(c, 381, 32, 198, 6, '#fff', f.time / f.duration);
	}
	caption(c, points(f.score), 890, 30, 27, '#fff', 'right');
	if (f.chain >= 5) caption(c, f.chain + ' CHAIN   ×' + multiplier(f), 890, 50, 17, '#ffe477', 'right');
	if (!f.rush) for (let i = 0; i < 3; i++) {
		const x = 708 + i * 22;
		circle(c, x, 24, 9, '#0c2347');
		circle(c, x, 24, 6, f.rescued & 1 << i ? '#68ffd6' : '#a3bedb', f.rescued & 1 << i ? 0 : 1.4);
	}
	const line = radio(f, device);
	if (line) {
		const [person, words] = line;
		c.font = '600 17px Barlow, sans-serif';
		const width = Math.max(310, c.measureText(words).width + 86);
		const x = 480 - width / 2;
		c.save();
		if (f.pilot.y > 401) c.translate(0, -418);
		c.fillStyle = '#081e3cf0';
		c.fillRect(x, 477, width, 55);
		c.drawImage(art.crew, person % 2 * 320, Math.floor(person / 2) * 320, 320, 320, x, 477, 55, 55);
		caption(c, names[person]?.toUpperCase() ?? '', x + 67, 497, 15, '#ffda6b');
		c.font = '600 17px Barlow, sans-serif';
		c.fillStyle = '#fff';
		c.fillText(words, x + 67, 519);
		c.restore();
	}
};

export const painter = function (canvas: HTMLCanvasElement, consolePanel: HTMLElement, art: Art, sky: HTMLImageElement) {
	const c = canvas.getContext('2d', { alpha: false });
	if (!c) throw new Error('Missing game canvas');
	let particles: (Effect & { age: number })[] = [];
	const tall = matchMedia('(max-aspect-ratio: 9/10)');
	let shake = 0;
	let elapsed = 0;
	return function (f: Flight, dt: number, device: Device) {
		if (f.state !== 'flying') elapsed += dt;
		for (const effect of f.effects) {
			particles.push({ ...effect, age: 0 });
			if (effect.kind === 'hurt') shake = 8;
			if (effect.kind === 'release') shake = 3;
		}
		if (elapsed && elapsed < 1 && f.state === 'clear' && f.boss && Math.floor(elapsed * 17) !== Math.floor((elapsed - dt) * 17)) {
			particles.push({ x: f.boss.x + Math.sin(elapsed * 76) * 125, y: f.boss.y + Math.sin(elapsed * 43) * 45, kind: 'wreck', age: 0 });
			shake = 6;
		}
		f.effects.length = 0;
		c.setTransform(canvas.width / 960, 0, 0, canvas.height / 540, 0, 0);
		drawSky(c, sky, f.level, f.time + elapsed);
		c.save();
		shake *= Math.exp(-10 * dt);
		c.translate(shake * Math.sin(f.time * 93 + elapsed * 94), shake * Math.sin(f.time * 156 + elapsed * 78));
		scene(c, f, art, elapsed);
		particles = particles.filter(function (p) {
			p.age += dt;
			const cool = p.kind === 'save' || p.kind === 'catch' || p.kind === 'release';
			const big = p.kind === 'wreck' || p.kind === 'hurt';
			const life = p.kind === 'spark' ? 0.12 : big ? 0.47 : 0.29;
			const t = p.age / life;
			if (t < 1) {
				const scale = (big || p.label ? 58 : p.kind === 'spark' ? 12 : 27);
				c.globalAlpha = 1 - t;
				if (big) circle(c, p.x, p.y, scale * (0.64 + t) * 0.7, '#ff5124');
				circle(c, p.x, p.y, (1 - t) * scale * 0.53, cool ? '#6afaff' : '#ffeb83');
				circle(c, p.x, p.y, (1 - t) * scale * 0.38, '#fff');
				circle(c, p.x, p.y, scale * (0.4 + t), cool ? '#7dffff' : '#fff5cd', 2);
				for (let n = 0; n < (big ? 15 : 6); n++) {
					const a = n * 2.4 + p.x;
					const d = Math.sqrt(t) * scale * (1 + (n % 4) / 4);
					circle(c, p.x + Math.cos(a) * d - 58 * p.age, p.y + Math.sin(a) * d, (1 - t) * (big ? 6 : 3), cool ? '#d4ffff' : '#ffba54');
				}
				c.globalAlpha = 1;
			}
			if (!p.label) return t < 1;
			const x = Math.min(860, Math.max(95, p.x));
			const y = p.y < 139 ? p.y + 54 + p.age * 46 : p.y - 40 - 50 * p.age;
			c.globalAlpha = Math.min(1, Math.max(0, 3 - 3 * p.age));
			c.fillStyle = '#072140dc';
			c.fillRect(x - 62, y - 19, 124, 26);
			caption(c, p.label, x, y, 18, '#fff4a7', 'center');
			c.globalAlpha = 1;
			return p.age < 1;
		});
		c.restore();
		if (tall.matches) render(instruments(f, device), consolePanel);
		else if (f.state === 'flying') hud(c, f, art, device);
		if (f.immunity > 1.3 && !elapsed) {
			c.fillStyle = 'rgba(255,65,39,' + (f.immunity - 1.3) * 0.79 + ')';
			c.fillRect(0, 0, 960, 540);
		}
	};
};
