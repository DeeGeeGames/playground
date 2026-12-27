import { html, render } from 'lit-html';
import { digits, missionAt, points, names, type Line } from './campaign';
import { multiplier, salvoSize, wingAt, type Flight, type Effect, type Point, type Shot } from './flight';
import { craft } from './waves';
import { drawSky } from './sky';
import { createPortrait } from './portraits';
import type { Device } from './input';

type Brush = CanvasRenderingContext2D;
// All coordinates are in sheet pixels, with the flame roots just inside the metal.
interface Sprite {
	frame: [left: number, top: number, width: number, height: number];
	nozzles: [x: number, y: number, radius: number][];
}
const fleet: Sprite[] = [
	{ frame: [112, 115, 276, 129], nozzles: [[333, 159, 9], [339, 192, 9]] },
	{ frame: [626, 7, 292, 351], nozzles: [] },
	{ frame: [1194, 138, 172, 75], nozzles: [[1360, 180, 8]] },
	{ frame: [46, 429, 405, 200], nozzles: [[434, 528, 16]] },
	{ frame: [534, 402, 462, 245], nozzles: [[971, 534, 18]] },
	{ frame: [1080, 375, 396, 295], nozzles: [[1461, 526, 15]] },
	{ frame: [96, 710, 304, 276], nozzles: [] },
	{ frame: [495, 731, 501, 233], nozzles: [[981, 851, 23]] },
	{ frame: [1039, 730, 468, 215], nozzles: [[1494, 847, 23]] },
];
export const guardians: Sprite[] = [
	{ frame: [19, 6, 704, 314], nozzles: [[708, 161, 16], [708, 216, 16]] },
	{ frame: [760, 5, 773, 318], nozzles: [[1520, 180, 10], [1520, 220, 10]] },
	{ frame: [8, 324, 719, 324], nozzles: [[715, 475, 19], [715, 527, 17]] },
	{ frame: [760, 334, 772, 303], nozzles: [] },
	{ frame: [7, 657, 739, 355], nozzles: [[667, 824, 12], [667, 864, 12]] },
	{ frame: [750, 637, 800, 386], nozzles: [[1538, 820, 11], [1538, 865, 11]] },
];

const load = async function (name: string) {
	const img = new Image();
	img.src = './' + name + '.webp';
	await img.decode();
	return img;
};
const atlas = async function (name: string, frames: Sprite[]) {
	const source = await load(name);
	return frames.map(function ({ frame, nozzles }) {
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
		const engines = nozzles.map(([x, y, radius]) => ({
			x: x - frame[0] - tile.width / 2,
			y: y - frame[1] - tile.height / 2,
			radius,
		}));
		return { tile, flash, engines };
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

const jet = function (c: Brush, x: number, y: number, size: number, radius: number, time: number, friendly: boolean) {
	c.save();
	c.translate(x, y);
	c.scale(-size * (1 + 0.12 * Math.sin(time * 68)), radius);
	const trail = c.createLinearGradient(-1, 0, 0, 0);
	trail.addColorStop(0, '#ffffff00');
	trail.addColorStop(0.7, friendly ? '#49daffbb' : '#ff327fac');
	trail.addColorStop(1, '#fff');
	c.fillStyle = trail;
	c.beginPath();
	c.moveTo(0, -1);
	c.bezierCurveTo(-0.3, -1.5, -0.55, -0.35, -1, 0);
	c.bezierCurveTo(-0.55, 0.35, -0.3, 1.5, 0, 1);
	c.fill();
	c.fillStyle = '#ffffffc0';
	c.beginPath();
	c.moveTo(0, -0.6);
	c.lineTo(-0.43, 0);
	c.lineTo(0, 0.6);
	c.fill();
	c.restore();
};

interface Pose { angle?: number; thrust?: number; flash?: boolean }
const sprite = function (c: Brush, tile: Art['planes'][number] | undefined, point: Point, width: number, time: number,
	{ angle = 0, thrust, flash = false }: Pose = {}) {
	if (!tile) return;
	const scale = width / tile.tile.width;
	const height = scale * tile.tile.height;
	c.save();
	c.translate(point.x, point.y);
	c.rotate(angle);
	const friendly = thrust !== undefined;
	if (friendly) c.scale(-1, 1);
	const length = friendly ? width * thrust : Math.min(116, width * 0.58);
	for (const { x, y, radius } of tile.engines) {
		jet(c, x * scale, y * scale, length, radius * scale, time + y, friendly);
	}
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

interface PilotPose {
	x: number;
	angle: number;
	thrust: number;
	exit: number;
	clock: number;
}

// Use the simulation clock for samples so high-refresh displays don't lay
// multiple streaks at the same position between physics steps.
const flightMotion = function () {
	const wake: { x: number; y: number; angle: number; time: number; bank: number }[] = [];
	const lifetime = 0.27;
	const wind = 550;
	let thrust = 1;
	return function (c: Brush, f: Flight, elapsed: number): PilotPose {
		const clock = f.time + elapsed;
		const exit = f.state === 'clear' ? 580 * elapsed ** 3 : 0;
		const x = f.pilot.x + exit;
		const bank = f.state === 'down' ? 0 : f.roll * Math.max(0, 1 - elapsed * 4);
		const angle = bank * 0.26;
		const last = wake.at(-1);
		if (last && clock > last.time) {
			const dt = clock - last.time;
			const speed = (x - last.x) / dt;
			const drive = (f.shield ? 0.7 : 1) + Math.max(-0.45, Math.min(0.85, speed / 670));
			thrust += (drive - thrust) * (1 - Math.exp(-12 * dt));
		}
		if (clock !== last?.time) wake.push({ x, y: f.pilot.y, angle, time: clock, bank: Math.abs(bank) });
		while (wake[0] && clock - wake[0].time > lifetime) wake.shift();

		// Wind carries each pair of wingtip vortices aft as the plane turns.
		const first = wake[0];
		if (first && first.time < clock && wake.some(p => p.bank > 0.15)) {
			const tail = first.x - wind * (clock - first.time);
			const vapor = c.createLinearGradient(tail - 6, 0, x - 6, 0);
			for (const p of wake) {
				const age = clock - p.time;
				const offset = (p.x - wind * age - tail) / (x - tail);
				vapor.addColorStop(Math.max(0, Math.min(1, offset)), 'rgba(220,250,255,' + p.bank * 0.76 * (1 - age / lifetime) + ')');
			}
			c.save();
			c.lineJoin = 'round';
			c.lineWidth = 1.7;
			c.strokeStyle = vapor;
			c.beginPath();
			for (const side of [-15, 15]) {
				for (const p of wake) {
					const px = p.x - 6 - side * Math.sin(p.angle) - (clock - p.time) * wind;
					const py = p.y + side * Math.cos(p.angle) - 6 * Math.sin(p.angle);
					if (p === first) c.moveTo(px, py);
					else c.lineTo(px, py);
				}
			}
			c.stroke();
			c.restore();
		}
		return { x, angle, thrust, exit, clock };
	};
};

const pilot = function (c: Brush, f: Flight, art: Art, { x, angle, thrust, exit, clock }: PilotPose) {
	const y = f.pilot.y;
	if (f.loadout.wing) {
		const wing = wingAt(f);
		wing.x += exit;
		sprite(c, art.planes[2], wing, 43, clock, { angle, thrust });
	}
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	if (f.immunity > 0 && f.time * 9 % 1 < 0.5) c.globalAlpha = 0.51;
	sprite(c, art.planes[0], { x: 0, y: 0 }, 69, clock, { thrust });
	if (f.gun > 0.055 && !f.shield && f.state === 'flying') {
		const power = Math.min(1, (f.gun - 0.055) * 25);
		c.translate(34, 2);
		c.scale(power, power);
		c.fillStyle = f.loadout.gun === 2 ? '#5cfcff' : '#ffd14e';
		c.beginPath();
		c.moveTo(-3, 0);
		c.lineTo(5, -8);
		c.lineTo(4, -2);
		c.lineTo(22, 0);
		c.lineTo(4, 2);
		c.lineTo(5, 8);
		c.fill();
		circle(c, 2, 0, 3, '#fff');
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

const friendlyFire = function (c: Brush, f: Flight) {
	for (const s of f.shots) {
		if (s.kind === 'plasma') continue;
		if (s.kind === 'missile') contrail(c, s);
		c.save();
		c.translate(s.x, s.y);
		c.rotate(Math.atan2(s.vy, s.vx));
		const missile = s.kind === 'missile';
		const length = missile ? 31 : 34;
		const color = missile ? '#46fbff' : s.kind === 'guided' ? '#aef8ff' : '#ffe26c';
		c.fillStyle = s.kind === 'slug' ? '#ff801088' : '#00fff875';
		c.beginPath();
		c.moveTo(-length, 0);
		c.lineTo(-3, -3.5);
		c.arc(-3, 0, 3.5, -Math.PI / 2, Math.PI / 2);
		c.fill();
		c.fillStyle = color;
		c.beginPath();
		c.ellipse(-9, 0, 11, 2.3, 0, 0, tau);
		c.fill();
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

const incomingFire = function (c: Brush, f: Flight) {
	for (const s of f.shots) {
		if (s.kind !== 'plasma') continue;
		circle(c, s.x, s.y, 12, '#ff1d8375');
		circle(c, s.x, s.y, 8, '#7c084d');
		circle(c, s.x, s.y, 6.5, '#ff1886');
		circle(c, s.x, s.y, 3.7, '#fff');
	}
};

const hostiles = function (c: Brush, f: Flight, art: Art) {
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
		sprite(c, image, e, e.width, f.time, { angle: e.kind === 'mine' ? e.age * 1.3 : 0, flash: e.flash > 0 });
		if (!boss && e.max > 10 && e.hp < e.max) {
			c.fillStyle = '#32223d';
			c.fillRect(e.x - 21, e.y - 33, 42, 5);
			c.fillStyle = '#ffbd68';
			c.fillRect(e.x - 20, e.y - 32, 40 * e.hp / e.max, 3);
		}
	}
};

const rescuePods = function (c: Brush, f: Flight, art: Art) {
	for (const pod of f.pods) {
		circle(c, pod.x, pod.y, 41 + 3 * Math.sin(f.time * 6), '#a6ffde', 2);
		sprite(c, art.planes[1], pod, 49, f.time);
		c.fillStyle = '#064747';
		c.beginPath();
		c.roundRect(pod.x - 21, pod.y + 31, 42, 21, 8);
		c.fill();
		caption(c, 'SOS', pod.x, pod.y + 47, 18, '#78ffd5', 'center');
	}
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

interface Panel {
	line: Line | undefined;
	notice: string | undefined;
	kit: HTMLCanvasElement;
	speaker: HTMLCanvasElement;
}

const instruments = function (f: Flight, { notice, line, kit, speaker }: Panel) {
	const m = missionAt(f.level);
	const boss = f.boss;
	return html`<div class="gauges">
		<div class="readout"><h3>${notice ?? digits(f.level + 1) + '   ' + m.name}</h3><b>${points(f.score)}</b></div>
		<div class="readout">
			${kit}
			<div class="meters">
				<div>Armor &nbsp; ${f.armor} / ${f.maxArmor}</div>
				<meter min="0" max="1" value=${f.armor / f.maxArmor}></meter>
				<div>${f.exhausted ? 'Release' : 'Field'} · ${f.caught} caught</div>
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
		${line ? html`${speaker}
			<div><h3>${names[line[0]]}</h3>${line[1]}</div>`
			: html`<h3>${boss ? m.boss + '   /   Phase ' + (boss.phase + 1) : m.boss + '   /   ' + Math.ceil(f.duration - f.time) + 's'}</h3>`}
	</div>`;
};

const hud = function (c: Brush, f: Flight, art: Art, { notice, line, kit, speaker }: Panel) {
	const mission = missionAt(f.level);
	const shade = c.createLinearGradient(0, 0, 0, 70);
	shade.addColorStop(0, '#061737d9');
	shade.addColorStop(1, '#06173700');
	c.fillStyle = shade;
	c.fillRect(0, 0, 960, 70);
	c.drawImage(art.crew, 0, 0, 320, 320, 12, 9, 42, 42);
	c.drawImage(kit, 12, 9, 42, 42);
	caption(c, 'KIT', 63, 24, 17);
	const segment = 147 / f.maxArmor;
	for (let i = 0; i < f.maxArmor; i++) {
		bar(c, 95 + i * segment, 12, segment - 1, 13, f.armor <= 2 ? '#ff655d' : '#ffce4f', i < f.armor ? 1 : 0);
	}
	caption(c, f.exhausted ? 'RELEASE' : 'FIELD', 63, 45, 15, '#97ffff');
	bar(c, 120, 34, 122, 10, '#59f3ff', f.cell);
	const boss = f.boss;
	const title = boss ? mission.boss + '   /   ' + (boss.phase + 1) : digits(f.level + 1) + '    ' + mission.name;
	caption(c, (notice ?? title).toUpperCase(), 480, 24, boss || notice ? 20 : 18, notice ? '#ffe477' : '#fff', 'center');
	if (boss) {
		bar(c, 306, 32, 348, 11, '#ff516b', Math.max(0, boss.hp / boss.max));
	} else {
		bar(c, 381, 32, 198, 6, '#fff', f.time / f.duration);
	}
	caption(c, points(f.score), 890, 30, 27, '#fff', 'right');
	const streak = f.chain >= 5 ? '   /   ' + f.chain + ' CHAIN ×' + multiplier(f) : '';
	caption(c, f.caught + ' CAUGHT' + streak, 890, 50, 17, '#ffe477', 'right');
	if (!f.rush) for (let i = 0; i < 3; i++) {
		const x = 708 + i * 22;
		circle(c, x, 24, 9, '#0c2347');
		circle(c, x, 24, 6, f.rescued & 1 << i ? '#68ffd6' : '#a3bedb', f.rescued & 1 << i ? 0 : 1.4);
	}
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
		c.drawImage(speaker, x, 477, 55, 55);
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
	const kit = createPortrait();
	const speaker = createPortrait();
	const motion = flightMotion();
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
		const pose = motion(c, f, elapsed);
		hostiles(c, f, art);
		let milestone: string | undefined;
		let salvo: string | undefined;
		particles = particles.filter(function (p) {
			p.age += dt;
			const cool = p.kind === 'save' || p.kind === 'catch' || p.kind === 'release';
			const big = p.kind === 'wreck' || p.kind === 'hurt';
			const life = p.kind === 'spark' ? 0.12 : big ? 0.47 : 0.29;
			const t = p.age / life;
			if (t < 1) {
				const scale = (big || p.label ? 58 : p.kind === 'spark' ? 12 : 27);
				c.globalAlpha = 1 - t;
				if (big) {
					const radius = scale * (0.64 + t);
					const flame = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
					flame.addColorStop(0, '#ffed76');
					flame.addColorStop(0.48, '#ff5815');
					flame.addColorStop(1, '#ff2e0000');
					c.fillStyle = flame;
					c.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
				}
				circle(c, p.x, p.y, (1 - t) * scale * 0.53, cool ? '#6afaff' : '#ffeb83');
				circle(c, p.x, p.y, (1 - t) * scale * 0.38, '#fff');
				circle(c, p.x, p.y, scale * (0.4 + t), cool ? '#7dffff' : '#fff5cd', 2);
				c.fillStyle = cool ? '#d4ffff' : '#ffcc68';
				c.beginPath();
				for (let n = 0; n < (big ? 15 : 6); n++) {
					const a = n * 2.4 + p.x;
					const d = Math.sqrt(t) * scale * (1 + (n % 4) / 4);
					const r = (1 - t) * (big ? 3 : 2);
					const x = p.x + Math.cos(a) * d - 58 * p.age;
					const y = p.y + Math.sin(a) * d;
					c.moveTo(x, y);
					c.ellipse(x, y, r * 3, r, a, 0, tau);
				}
				c.fill();
				c.globalAlpha = 1;
			}
			if (p.label && p.age < 1) {
				if (p.kind === 'release') salvo = p.label;
				else milestone = p.label;
				return true;
			}
			return t < 1;
		});
		// Keep the pods, pilot and catchable fire clear of explosions and gun trails.
		if (f.state === 'flying') friendlyFire(c, f);
		rescuePods(c, f, art);
		if (f.state !== 'down') pilot(c, f, art, pose);
		if (f.state === 'flying') incomingFire(c, f);
		c.restore();
		const line = radio(f, device);
		kit.cue(line?.[0] === 0 ? line : undefined);
		kit.advance(dt);
		speaker.cue(line);
		if (line) speaker.advance(dt);
		const ready = salvoSize(f);
		const notice = ready ? 'RELEASE · ' + ready + (ready === 1 ? ' MISSILE' : ' MISSILES') : milestone ?? salvo;
		const panel = { line, notice, kit: kit.face, speaker: speaker.face };
		if (tall.matches) render(instruments(f, panel), consolePanel);
		else if (f.state === 'flying') hud(c, f, art, panel);
		if (f.immunity > 1.3 && !elapsed) {
			c.fillStyle = 'rgba(255,65,39,' + (f.immunity - 1.3) * 0.79 + ')';
			c.fillRect(0, 0, 960, 540);
		}
	};
};
