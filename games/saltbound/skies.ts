import { rng, type Planet } from './campaign';

type SkyPaint = CanvasRenderingContext2D;

// Zenith, sunset, horizon, sun, distant hills, near hills, haze and surface.
export const atmosphere = {
	cinder: ['#260f36', '#d44632', '#ffab3d', '#fff19a', '#983031', '#421c2a', '#c96332', '#201827'],
	rime: ['#242663', '#9c9ce9', '#ebffff', '#fffedc', '#818ac3', '#477c96', '#98c9e1', '#266085'],
	verdant: ['#095179', '#55cbb6', '#f9f9ae', '#ffface', '#388c78', '#0c4c54', '#8cc7a8', '#123c33'],
	umbra: ['#03061c', '#201447', '#c081d9', '#fffbe4', '#674789', '#281a54', '#7d58a1', '#16102a'],
} as const;

const rim = function (c: SkyPaint, x: number, y: number, radius: number, tint: string) {
	const halo = c.createRadialGradient(x, y, radius * 0.98, x, y, radius * 1.32);
	halo.addColorStop(0, tint + 'bd');
	halo.addColorStop(0.25, tint + '48');
	halo.addColorStop(1, tint + '00');
	c.fillStyle = halo;
	c.fillRect(x - 2 * radius, y - 2 * radius, 4 * radius, 4 * radius);
};

// Bake shaded celestial bodies into the panoramic texture. Project the storms
// and cloud belts onto the sphere before quantizing its illumination.
const orb = function (c: SkyPaint, cx: number, cy: number, radius: number, planet: Planet) {
	const gas = planet === 'umbra';
	const tones = gas
		? ['#8b306d', '#be527e', '#db747c', '#efa884', '#ffce9e', '#ffdfb4']
		: planet === 'rime'
			? ['#485abd', '#6960c0', '#8c76dc', '#b88ee9', '#d3aff2', '#ffe1ff']
			: ['#bac3da', '#ccd9e0', '#ffefd2'];
	const light = gas ? '#ffe0a9' : '#fff6f8';
	const dark = gas ? '#170e41' : planet === 'rime' ? '#352972' : '#76758f';
	rim(c, cx, cy, radius, light);
	c.save();
	c.translate(cx, cy);
	const tilt = gas ? 0.21 : -0.26;
	const sine = Math.sin(tilt), cosine = Math.cos(tilt);
	const rings = function (front: boolean) {
		if (planet !== 'rime') return;
		// Rings alternate between translucent ice dust and bright narrow bands.
		for (let i = 0; i < 31; i++) {
			if (i === 7 || i === 8 || i === 26) continue;
			const size = radius * (1.26 + 0.043 * i);
			c.lineWidth = i % 6 === 0 ? 2 : 1.4;
			c.strokeStyle = i % 6 === 0 ? '#fff7ff' : i % 3 === 0 ? '#a384e5c8' : '#edcbfe94';
			c.beginPath();
			c.ellipse(0, 0, size, 0.2 * size, tilt, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
			c.stroke();
		}
	};
	rings(false);
	for (let j = -radius; j < radius; j += 2) {
		for (let i = -radius; i < radius; i += 2) {
			const x = (i * cosine + j * sine) / radius, y = (-i * sine + j * cosine) / radius;
			const d = 1 - x * x - y * y;
			if (d < 0) continue;
			const z = Math.sqrt(d);
			const storm = Math.hypot((x - 0.3) * 0.64, y + 0.12);
			const band = y + 0.19 * z + Math.sin(x * 9 + 7 * y) * 0.009;
			const waves = gas && storm < 0.13
				? Math.cos(storm * 66)
				: 0.53 * Math.sin(19 * band) + 0.27 * Math.cos(41 * band) + 0.2 * Math.sin(72 * band + 9 * x);
			c.fillStyle = tones[Math.floor((waves * 0.49 + 0.5) * tones.length)] ?? light;
			c.fillRect(i, j, 2, 2);
			const value = Math.min(0.97, Math.max(0, 0.41 - x * 0.91 + 0.24 * y - 0.11 * z));
			c.fillStyle = z < 0.23 ? light : dark;
			c.globalAlpha = z < 0.23 ? 0.74 : Math.floor(value * 10) / 10;
			c.fillRect(i, j, 2, 2);
			c.globalAlpha = 1;
		}
	}
	rings(true);
	c.restore();
};

export const overhead = function (c: SkyPaint, planet: Planet) {
	if (planet === 'umbra') {
		orb(c, 1343, 343, 139, 'umbra');
		orb(c, 1498, 303, 15, 'brine');
	} else if (planet === 'rime') {
		orb(c, 1355, 366, 69, 'rime');
	} else if (planet === 'brine') {
		orb(c, 1313, 347, 30, 'brine');
	} else if (planet === 'verdant') {
		orb(c, 1350, 362, 32, 'brine');
		orb(c, 1417, 324, 15, 'brine');
	}
};

// Repeating silhouettes beyond the ground geometry replace the port cranes
// on the outer worlds, including the rear hemisphere when circling an enemy.
export const skyline = function (c: SkyPaint, planet: keyof typeof atmosphere, seed: number) {
	const random = rng(seed + 703);
	const [, , , , far, near] = atmosphere[planet];
	if (planet === 'rime') {
		// Three uneven folds with ice on the sun-facing ridges.
		for (let layer = 0; layer < 3; layer++) {
			let drift = 0;
			for (let i = 0; i < 3072; i += 2) {
				drift = drift * .89 + 5 * (random() - .5);
				const u = (i / 3072) * Math.PI * 2 + layer;
				const rise = Math.sin(u * 17) * 25 + Math.sin(u * 41) * 8 + 7 * Math.cos(u * 73);
				const y = Math.floor(434 + layer * 19 - Math.abs(rise) + drift);
				c.fillStyle = layer === 0 ? '#a4aed3' : layer === 1 ? '#75a5c6' : '#5488ac';
				c.fillRect(i, y, 2, 118);
				c.fillStyle = layer === 0 ? '#f6fdff' : layer === 1 ? '#b3d5f3' : '#84c4df';
				c.fillRect(i, y, 2, 4 + Math.floor(Math.abs(rise) * (.43 + .29 * Math.sin(u * 95))));
			}
		}
		return;
	}
	for (let i = 0; i < 3072; i += 6) {
		const y = Math.floor(468 + 8 * Math.cos(i * 0.03) + random() * 14);
		if (planet === 'verdant') {
			const h = Math.floor(random() * 39);
			c.fillStyle = near;
			c.fillRect(i, y - h, 5, h + 36);
			c.fillRect(i - 7, y - h - 6, 19, 15);
			c.fillStyle = '#177566';
			c.fillRect(i - 6, y - h - 7, 16, 5);
		} else if (planet === 'cinder') {
			const h = Math.floor(random() * 53);
			c.fillStyle = near;
			c.fillRect(i, y - h, 11, h + 64);
			c.fillStyle = '#ff6f24';
			c.fillRect(i, y - h, 6, 2);
		} else {
			const h = Math.floor(random() * 45);
			c.fillStyle = near;
			c.fillRect(i, y, 7, 72);
			if (i % 18) continue;
			const lean = random() * 0.62 - 0.31;
			for (let k = 0; k < h; k += 3) {
				const w = Math.ceil((h - k) * 0.19);
				const x = i - Math.floor(k * lean);
				c.fillStyle = far;
				c.fillRect(x - w, y - k, w, 3);
				c.fillStyle = near;
				c.fillRect(x, y - k, w, 3);
			}
		}
	}
	if (planet !== 'cinder') return;
	for (const x of [245, 928, 1338, 2130, 2610]) {
		const peak = 321 + x % 47;
		const glow = c.createRadialGradient(x, peak, 0, x, peak, 94);
		glow.addColorStop(0, '#ffdd49');
		glow.addColorStop(1, '#ff741300');
		c.fillStyle = glow;
		c.fillRect(x - 94, peak - 94, 188, 188);
		for (let j = 0; j < 148; j += 2) {
			const w = Math.floor(16 + j * 1.21 + Math.sin(j * 0.1) * 4 + random() * 5);
			c.fillStyle = '#371b2a';
			c.fillRect(x - w, peak + j, w * 2, 4);
			c.fillStyle = '#531d29';
			c.fillRect(x - w + 3, peak + j, Math.floor(w * .39), 4);
			c.fillStyle = '#87292b';
			c.fillRect(x + Math.floor(w * .63), peak + j, Math.floor(w * .36), 4);
			if (j < 5) {
				c.fillStyle = '#ffe665';
				c.fillRect(x - w + 3, peak + j, 2 * w - 6, 2);
			} else {
				for (let i = -1; i <= 1; i++) {
					const path = x + Math.floor((i - 0.13) * w * 0.57 + 4 * Math.sin(j * 0.19 + i));
					c.fillStyle = '#b63223';
					c.fillRect(path - 5, peak + j, 11, 3);
					c.fillStyle = j < 46 ? '#ffb425' : '#f45a11';
					c.fillRect(path - 2, peak + j, 5, 3);
				}
			}
		}
		for (let i = 0; i < 270; i++) {
			const d = random() * 102;
			c.fillStyle = i % 3 ? '#ff622b' : '#fff562';
			c.fillRect(Math.floor(x + (random() - 0.36) * (12 + d * 1.1)), Math.floor(peak - d), 2, 2);
		}
	}
};
