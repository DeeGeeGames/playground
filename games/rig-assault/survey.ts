import { palettes } from './land-biomes';
import type { Battlefield } from './terrain';

// A north-up relief sketch for the briefing. No WebGL context or battle
// resources are needed while browsing the maps.
export const drawSurvey = function (canvas: HTMLCanvasElement, map: Battlefield) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const { boundary, biome, elevation } = map;
	const side = canvas.width, scale = side / (2 * boundary);
	const plot = function (value: number) { return (value + boundary) * scale; };
	const relief = ctx.createImageData(side, side);
	const { low, high } = palettes[biome];
	const step = biome === 'pass' ? 2 : 12;
	for (let j = 0; j < side; j++) {
		for (let i = 0; i < side; i++) {
			const x = i / scale - boundary, z = j / scale - boundary;
			const y = elevation(x, z);
			const slope = (y - elevation(x - 3, z - 3)) / 3;
			const tier = Math.floor(y / step);
			const light = (.76 + slope * .72) * (tier !== Math.floor((y - .08 * step) / step) ? .61 : 1);
			const t = Math.max(0, Math.min(1, .35 + tier * .089));
			const offset = (j * side + i) * 4;
			for (let k = 0; k < 3; k++) {
				const shift = (2 - k) * 8;
				relief.data[offset + k] = light * ((low >> shift & 255) * (1 - t) + (high >> shift & 255) * t);
			}
			relief.data[offset + 3] = 255;
		}
	}
	ctx.putImageData(relief, 0, 0);
	for (const { points, width } of map.roads) {
		ctx.beginPath();
		for (const point of points) ctx.lineTo(plot(point.x), plot(point.z));
		ctx.lineWidth = width * scale;
		ctx.strokeStyle = '#f4e7c58c';
		ctx.stroke();
	}
	for (const { x, z, r } of map.obstacles) {
		ctx.fillStyle = '#05132598';
		ctx.beginPath();
		ctx.arc(plot(x), plot(z), r * scale, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.fillStyle = '#d5f3ff38';
	for (let i = 1; i < 8; i++) {
		ctx.fillRect(side * i / 8, 0, 1, side);
		ctx.fillRect(0, side * i / 8, side, 1);
	}
	ctx.font = '28px Condensed, sans-serif';
	ctx.textAlign = 'center';
	for (const [i, { x, z, north, south }] of map.fronts.entries()) {
		for (const base of [north, south]) {
			const dx = plot(base.x), dz = plot(base.z), sign = base === north ? 1 : -1;
			ctx.beginPath();
			ctx.moveTo(dx - 12, dz - 8 * sign);
			ctx.lineTo(dx, dz + 7 * sign);
			ctx.lineTo(dx + 12, dz - 8 * sign);
			ctx.lineWidth = 10;
			ctx.strokeStyle = '#0d1825';
			ctx.stroke();
			ctx.lineWidth = 6;
			ctx.strokeStyle = base === north ? '#ff8269' : '#60e7ff';
			ctx.stroke();
		}
		ctx.beginPath();
		ctx.arc(plot(x), plot(z), 21, 0, Math.PI * 2);
		ctx.fillStyle = '#0d1922';
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = ctx.fillStyle = '#fff6e5';
		ctx.stroke();
		ctx.fillText('ABC'.charAt(i), plot(x), plot(z) + 10);
	}
};
