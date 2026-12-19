import { ease, halo, heart, ring, sprite, star, tongue, unit, type Pen, type Art } from './paint';
import { landscape } from './stage';

export const openingLines = [
	[0, 'Prince Pip', 'One more dance, Starbell?'],
	[2.6, 'Sticky Tongue', 'MINE! I need a prince for my family feast!'],
	[5.1, 'Prince Pip', 'Starbell! Follow the lights!'],
	[7.9, 'Starbell', 'Into the Dark Forest? Then that’s where I’m going!'],
] as const;
export const endingLines = [
	[0, 'Prince Pip', 'I knew you’d follow the lights.'],
	[3.6, 'Starbell', 'You owe me one last dance.'],
	[7.1, 'Prince Pip', 'How about the whole morning?'],
] as const;
export const sceneLength = 11.5;

const stageFloor = function (p: Pen, art: Art, offset: number) {
	const ridge = p.createLinearGradient(0, 350, 0, 489);
	ridge.addColorStop(0, '#8f80ad');
	ridge.addColorStop(0.06, '#ded0cc');
	ridge.addColorStop(0.09, '#67547b');
	ridge.addColorStop(0.45, '#463065');
	ridge.addColorStop(1, '#201444');
	p.fillStyle = ridge;
	p.fillRect(0, 352, 960, 200);
	for (let i = 0; i < 18; i++) {
		const x = i * 80 - offset % 80;
		p.fillStyle = '#2414476b';
		p.fillRect(x, 362, 2, 86);
		p.fillStyle = '#ffdfc15a';
		p.fillRect(x + 2, 362, 2, 81);
	}
	for (let i = 0; i < 4; i++) sprite(p, art('hedge'), i * 640 + 320 - offset % 1280, 392, 641, 0, i % 2 ? -1 : 1);
};
const shadow = function (p: Pen, x: number, radius: number) {
	p.fillStyle = '#1a133c87';
	p.beginPath();
	p.ellipse(x, 355, radius, 8, 0, 0, Math.PI * 2);
	p.fill();
};

const prisoner = function (p: Pen, art: Art, x: number, y: number, angle: number, wrapped: number) {
	halo(p, x, y, 120, '#ffee957c');
	sprite(p, art('prince'), x, y, 155, angle);
	if (wrapped <= 0) return;
	p.save();
	p.translate(x, y);
	p.rotate(angle - 0.1);
	// One looping path, with the far turn hidden behind the prince's cape.
	const path = function (offset: number, width: number, color: string) {
		p.lineCap = 'round';
		p.lineWidth = width;
		p.strokeStyle = color;
		p.setLineDash([wrapped * 242, 250]);
		p.beginPath();
		p.moveTo(35, offset + 1);
		p.bezierCurveTo(4, offset + 10, -54, offset - 13, -55, offset + 7);
		p.bezierCurveTo(-57, offset + 25, 52, offset - 6, 47, offset + 17);
		p.bezierCurveTo(44, offset + 32, -15, offset + 34, -41, offset + 24);
		p.stroke();
	};
	path(0, 22, '#611439');
	path(0, 17, '#d61952');
	path(-2, 12, '#ff5378');
	path(-4, 3, '#ffb9c9');
	p.restore();
};

export const opening = function (p: Pen, art: Art, t: number, reduced: boolean) {
	const chase = t >= 7.06;
	const run = ease((t - 7.18) / 2.85);
	const stride = reduced ? 0 : Math.sin(t * 16);
	landscape(p, art, 0, reduced ? 0 : t * 0.23, chase ? 0.48 + run * 0.52 : ease(t / 11));
	stageFloor(p, art, chase && !reduced ? (t - 7.06) * 134 : 0);
	if (!chase) {
		const enter = ease((t - 2.15) / 0.86);
		const snap = ease((t - 4.77) / 0.38);
		const pull = ease((t - 5.85) / 0.78);
		const mx = 1170 - enter * 418;
		const px = 402 + 188 * pull;
		const py = 266 - pull * 64 - 28 * Math.sin(pull * Math.PI);
		shadow(p, mx, 110);
		shadow(p, px, 43 - pull * 20);
		const body = t > 3.45 && t < 4.69 ? 'sticky2' : 'sticky';
		const width = body === 'sticky2' ? 278 : 308;
		sprite(p, art(body), mx, 356 - width / 2 * art(body).height / art(body).width, width);
		if (snap > 0) tongue(p, mx - 52, 157, mx - 52 + (px - mx + 52) * snap, 157 + (py - 157) * snap, 16, 54 * (1 - pull));
		prisoner(p, art, px, py, pull * -0.28, ease((t - 5.09) / 0.24));
		if (t < 2.4) heart(p, 308, 164 + Math.cos(t * 3) * 5, 17);
	} else {
		const mx = 340 + 814 * run;
		const frame = stride > 0 ? 'run' : 'run2';
		const my = 361 - 152 * art(frame).height / art(frame).width - Math.abs(stride) * 13;
		const tx = mx + 376;
		shadow(p, tx, 70);
		sprite(p, art('toad'), tx, 285 - 53 * Math.abs(stride), 145, 0, -1);
		sprite(p, art(stride > 0 ? 'moth' : 'moth2'), tx - 58, 110 + 9 * stride, 166, -0.1, -1);
		sprite(p, art('boar'), tx + 189, 278 - 15 * Math.abs(stride), 174, 0, -1);
		shadow(p, mx, 115);
		sprite(p, art(frame), mx, my, 304, 0, -1);
		tongue(p, mx + 102, my - 40, mx + 170, my - 10, 16, 8);
		prisoner(p, art, mx + 173, my - 15, 0.17, 1);
	}
	const pursue = ease((t - 9.64) / 1.58);
	const hx = chase ? -90 + 260 * ease((t - 7.68) / 1.04) + pursue * 940 : 201 - 40 * ease((t - 2.15) / 0.86);
	const hy = 249 + (reduced ? 0 : 7 * Math.sin(t * 3.2)) - pursue * 96;
	const pose = t > 9.55 ? 'dash' : t > 7.7 ? 'cast' : t > 5 && t < 5.45 ? 'hurt' : 'idle';
	sprite(p, art(pose), hx, hy, 187, -pursue * 0.13);
	if (t > 7.7) halo(p, hx + 84, hy - 25, 51, '#fff294');
	const cut = unit(1 - Math.abs(t - 7.06) / 0.24);
	p.fillStyle = 'rgba(21,10,46,' + cut + ')';
	p.fillRect(0, 0, 960, 540);
};

export const ending = function (p: Pen, art: Art, time: number, reduced: boolean) {
	const t = time;
	if (t < 4.7) {
		landscape(p, art, 4, reduced ? 0 : t * 0.25, 1);
		const free = ease(t / 1.4);
		const meet = ease((t - 1.1) / 2.3);
		const x = 720 - 157 * meet;
		const y = 178 + free * 61;
		if (free < 1) {
			ring(p, x, y, 114 + free * 56, '#ffe3a2', 8 * (1 - free));
			halo(p, x, y, 166, '#ffe6cfa6');
		}
		sprite(p, art('prince'), x, y, 166);
		sprite(p, art('idle'), 218 + 162 * meet, 240, 195);
		if (meet > 0.75) heart(p, 478, 131, 26 * meet);
	}
	if (t >= 4.7) {
		const zoom = reduced ? 0 : unit((t - 4.7) / 7) * 48;
		p.drawImage(art('ending'), -zoom * 0.4, -zoom * 0.18, 960 + zoom, 540 + zoom * 0.5625);
	}
	if (!reduced) {
		for (let i = 0; i < 41; i++) {
			const x = (i * 161 + 90 * t) % 1000;
			const y = (i * 73 + 42 * t) % 580;
			star(p, x, y, 3 + 2 * Math.sin(i + t * 4), '#fff5b0', '', t + i, 4);
		}
	}
	p.fillStyle = 'rgba(255,249,223,' + unit(1 - Math.abs(t - 4.7) * 1.7) + ')';
	p.fillRect(0, 0, 960, 540);
};
