import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { obstacles } from './types';

export const sandSize = 216;
const tau = Math.PI * 2;

// A small repeated light map supplies sharp glints and grit close to the camera.
export const sandGrain = function(random: () => number) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 512;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing canvas context');
	ctx.fillStyle = '#bbbbbb';
	ctx.fillRect(0, 0, 512, 512);
	for (let i = 0; i < 15000; i++) {
		const size = 0.5 + random() ** 4 * 3;
		ctx.fillStyle = i % 2 ? '#ffffffa0' : '#38233830';
		ctx.fillRect(512 * random(), 512 * random(), 2 * size, size);
	}
	const grain = new CanvasTexture(canvas);
	grain.wrapS = grain.wrapT = RepeatWrapping;
	grain.repeat.set(18, 18);
	return grain;
};

// Paint a continuous map in world coordinates. The access roads and tire
// tracks double as landmarks when circling the arena.
export const paintSand = function(random: () => number) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 2048;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing canvas context');
	ctx.translate(canvas.width / 2, canvas.height / 2);
	ctx.scale(canvas.width / sandSize, canvas.height / sandSize);
	const spread = function() { return (random() - 0.5) * sandSize; };
	const circle = function(x: number, z: number, r: number, color: string) {
		ctx.beginPath();
		ctx.arc(x, z, r, 0, tau);
		ctx.fillStyle = color;
		ctx.fill();
	};
	ctx.fillStyle = '#dfa770';
	ctx.fillRect(-sandSize / 2, -sandSize / 2, sandSize, sandSize);

	// Wind ripples and ochre streaks run with the wind across the salt pan.
	for (let i = 0; i < 6400; i++) {
		const x = spread(), z = spread(), r = 0.1 + 11 * random() ** 3;
		ctx.beginPath();
		ctx.ellipse(x, z, r, r * 0.28, -0.25 + 0.15 * Math.sin(z * 0.4 + x * 0.1), 0, tau);
		ctx.fillStyle = i % 2 ? '#ffeda522' : '#9a492911';
		ctx.fill();
	}
	for (let i = 0; i < 6; i++) {
		ctx.save();
		ctx.rotate(i * 1.05 + 0.18 * random());
		ctx.translate(24 + random() * 30, spread() * 0.5);
		const tire = ctx.createLinearGradient(0, -65, 0, 65);
		tire.addColorStop(0, '#88402100');
		tire.addColorStop(0.12, '#88402146');
		tire.addColorStop(0.82, '#88402146');
		tire.addColorStop(1, '#88402100');
		ctx.fillStyle = tire;
		ctx.globalAlpha = 0.35;
		ctx.fillRect(-5, -65, 10, 130);
		for (const x of [-2.6, 2.6]) {
			ctx.globalAlpha = 0.85;
			ctx.fillRect(x - 0.6, -65, 1.2, 130);
			for (let n = -65; n < 65; n += 0.65) {
				if (random() < 0.18) continue;
				ctx.fillRect(x - 0.7, n, 1.4, 0.24);
			}
		}
		ctx.restore();
	}

	const panel = function(x: number, z: number, w: number, h: number) {
		ctx.fillStyle = '#4a4044';
		ctx.fillRect(x, z, w, h);
		ctx.fillStyle = random() < 0.6 ? '#847978' : '#766f70';
		ctx.fillRect(x + 0.07, z + 0.07, w - 0.14, h - 0.14);
		ctx.fillStyle = '#bcae9b';
		ctx.fillRect(x + 0.07, z + 0.07, w - 0.14, 0.07);
		ctx.fillStyle = '#3d3c44';
		for (const end of [x + 0.26, x + w - 0.6]) {
			ctx.fillRect(end, z + 0.26, 0.35, 0.14);
			ctx.fillRect(end, z + h - 0.4, 0.35, 0.14);
		}
	};
	for (const angle of [0.45, 2.8, 4.5]) {
		ctx.save();
		ctx.rotate(angle);
		for (let z = 4; z < 92; z += 3) {
			if (random() * z > 23) continue;
			for (const x of [-3, 0]) {
				panel(x, z, 3, 3);
				ctx.fillStyle = '#fbb34f';
				ctx.fillRect(x < 0 ? -2.62 : 2.43, z, 0.19, 3);
				ctx.fillStyle = '#fff1c9';
				ctx.fillRect(x < 0 ? -0.22 : 0.12, z + 0.7, 0.1, 1.6);
			}
			// Drifting sand creeps back over the outer end of each road.
			ctx.fillStyle = '#dea26a';
			for (let i = 0; i < 9; i++) {
				const drift = (z + 5) * random() * 0.066;
				ctx.fillRect(i % 2 ? -3 : 3 - drift, z + i * 0.34, drift, 0.36);
			}
		}
		ctx.restore();
	}

	for (let i = 0; i < 56000; i++) {
		const x = spread(), z = spread(), r = 0.09 + 0.44 * random() ** 5;
		ctx.fillStyle = i % 2 ? '#90533840' : '#ffde9d66';
		ctx.fillRect(x, z, r * 1.8, r * 0.48);
	}
	for (const rock of obstacles) {
		const { x, z, r } = rock;
		for (let i = 0; i < 100; i++) {
			const a = tau * random(), d = r * (1 + random() ** 3 * 0.64);
			circle(x + d * Math.cos(a), z + d * Math.sin(a), 0.1 + random() * 0.42, '#763a3057');
		}
	}
	// Reflect the live perimeter lights in the sand. Point the worn chevrons
	// inward to make the boundary recognizable during a fast approach.
	const edge = ctx.createRadialGradient(0, 0, 86, 0, 0, 108);
	edge.addColorStop(0, '#ff6c2900');
	edge.addColorStop(4 / 22, '#ff422888');
	edge.addColorStop(8 / 22, '#ff6c2900');
	edge.addColorStop(1, '#e0aa73');
	ctx.fillStyle = edge;
	ctx.fillRect(-108, -108, 216, 216);
	ctx.save();
	for (let i = 0; i < 90; i++) {
		ctx.rotate(tau / 90);
		ctx.strokeStyle = '#6a2725a1';
		ctx.lineWidth = 0.3;
		ctx.beginPath();
		ctx.moveTo(-1.4, 89);
		ctx.lineTo(0, 88.2);
		ctx.lineTo(1.4, 89);
		ctx.stroke();
	}
	ctx.restore();
	const shadow = function(x: number, z: number, r: number, height: number) {
		ctx.beginPath();
		ctx.ellipse(x + 0.36 * height, z + 0.24 * height, r + height * 0.52, r, 0.6, 0, tau);
		ctx.fillStyle = '#46283960';
		ctx.fill();
	};
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = 4;
	return { texture, shadow };
};

// Keep close-up launch markings crisp without a large texture for the entire arena.
export const landingPad = function(random: () => number) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1024;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Missing canvas context');
	ctx.translate(512, 512);
	ctx.fillStyle = '#262937';
	ctx.fillRect(-512, -512, 1024, 1024);
	for (let y = -512; y < 512; y += 128) {
		for (let x = -512; x < 512; x += 256) {
			ctx.save();
			ctx.translate(x, y);
			ctx.fillStyle = '#979aa2';
			ctx.fillRect(1, 1, 253, 125);
			ctx.fillStyle = random() < 0.5 ? '#535969' : '#5b6070';
			ctx.fillRect(2, 3, 252, 123);
			ctx.fillStyle = '#383d4a';
			for (const u of [9, 231]) {
				for (const v of [9, 114]) ctx.fillRect(u, v, 16, 5);
			}
			for (let n = 0; n < 9; n++) ctx.fillRect(9, 39 + 6 * n, 23, 3);
			ctx.restore();
		}
	}
	const ring = function(r: number, width: number, color: string) {
		ctx.strokeStyle = color;
		ctx.lineWidth = width;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, tau);
		ctx.stroke();
	};
	ring(494, 34, '#383d4a');
	ring(346, 5, '#f1e8cc');
	ring(368, 2, '#f1e8cc');
	ring(436, 16, '#ffaf20');
	ctx.fillStyle = '#e3dbc6';
	ctx.font = 'bold 210px sans-serif';
	ctx.textAlign = 'center';
	ctx.fillText('07', 0, 78);
	for (let i = 0; i < 80; i++) {
		ctx.rotate(tau / 80);
		ctx.fillStyle = i % 5 === 0 ? '#fff0c7' : '#ffad21';
		ctx.save();
		ctx.translate(0, 486);
		ctx.transform(1, 0, -0.5, 1, 0, 0);
		ctx.fillRect(-8, -26, 16, 52);
		ctx.restore();
		if (i % 20 !== 0) continue;
		ctx.fillStyle = '#efede2';
		for (let n = 0; n < 3; n++) {
			const y = 230 + n * 30;
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(68, y - 24);
			ctx.lineTo(68, y - 40);
			ctx.lineTo(0, y - 16);
			ctx.lineTo(-68, y - 40);
			ctx.lineTo(-68, y - 24);
			ctx.fill();
		}
	}
	for (let i = 0; i < 42000; i++) {
		const x = random() * 1024 - 512, y = random() * 1024 - 512;
		ctx.fillStyle = i % 2 ? '#27283c32' : '#ffdea229';
		ctx.fillRect(x, y, 1 + random() ** 3 * 7, 1 + random() * 2);
	}
	const map = new CanvasTexture(canvas);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 4;
	return map;
};
