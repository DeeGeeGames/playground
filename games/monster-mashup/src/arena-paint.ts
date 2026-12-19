import { CanvasTexture, SRGBColorSpace } from 'three';

const waterfront = {
	name: 'BREAKWATER', sky: '#0873de', horizon: '#ffecbe', cloud: '#fffefa', shade: '#83cef5',
	sun: '#fff8ca', mist: '#b9e7f6', sea: '#089bbd', gleam: '#60edff', floor: '#636f85',
	plate: '#7a8a9c', paint: '#efe8c9', rim: '#ffbd35', ink: '#213757',
};

export const locationPalette = function (stage: number) {
	switch (stage) {
		case 1: return {
			name: 'CINDER BAY', sky: '#571b51', horizon: '#ffdb5a', cloud: '#b74445', shade: '#61274e',
			sun: '#fff9a5', mist: '#ff8a51', sea: '#d6321c', gleam: '#ffb122', floor: '#554254',
			plate: '#6b5061', paint: '#ffba72', rim: '#ff7823', ink: '#231932',
		};
		case 2: return {
			name: 'FROSTLINE', sky: '#4143ad', horizon: '#ffeee7', cloud: '#fff5f1', shade: '#99cdec',
			sun: '#fffdce', mist: '#b0dafa', sea: '#4c85c0', gleam: '#90e5ef', floor: '#5c82a6',
			plate: '#79a5be', paint: '#c2f9ff', rim: '#95ffff', ink: '#2a4b7a',
		};
		case 3: return {
			name: 'NEON QUAY', sky: '#17134a', horizon: '#e55790', cloud: '#5c438b', shade: '#38276d',
			sun: '#ffe3af', mist: '#ab629d', sea: '#2f2568', gleam: '#f152a3', floor: '#373666',
			plate: '#474973', paint: '#9dcafc', rim: '#ff639c', ink: '#191739',
		};
		case 4: return {
			name: 'SKYREACH', sky: '#1074b7', horizon: '#ffeabd', cloud: '#fffce4', shade: '#8fcbd0',
			sun: '#ffffcc', mist: '#b6ebd8', sea: '#99dfd6', gleam: '#edfff1', floor: '#607b73',
			plate: '#799488', paint: '#fff9c6', rim: '#ffce55', ink: '#2b4d53',
		};
		default: return waterfront;
	}
};

export const tau = Math.PI * 2;

export const paintTexture = function (width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('2D graphics unavailable');
	paint(context);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	return texture;
};

// A cylindrical backdrop would drift as the camera moves across the ring.
// Render the panorama on a distant plane, looking down the fixed -Z axis.
export const skyArt = function (stage: number, random: () => number) {
	const p = locationPalette(stage);
	return paintTexture(4096, 1024, function (c) {
		const sky = c.createLinearGradient(0, 280, 0, 820);
		sky.addColorStop(0, p.sky);
		sky.addColorStop(0.73, ['#51c8f6', '#fe5930', '#57badd', '#6547af', '#64ded7'][stage] ?? p.sky);
		sky.addColorStop(1, p.horizon);
		c.fillStyle = sky;
		c.fillRect(0, 0, 4096, 1024);
		const sun = stage === 3 ? 2250 : 1760;
		const height = stage === 2 ? 703 : 672;
		const disc = stage === 3 ? 86 : 63;
		const halo = c.createRadialGradient(sun, height, disc, sun, height, 340);
		halo.addColorStop(0, stage === 3 ? '#ff9665ae' : '#ffe6a6b0');
		halo.addColorStop(1, '#ffca7300');
		c.fillStyle = halo;
		c.fillRect(sun - 340, height - 340, 680, 680);
		c.fillStyle = p.sun;
		c.beginPath();
		c.arc(sun, height, disc, 0, tau);
		c.fill();

		if (stage === 3 || stage === 2) {
			for (let i = 0; i < 780; i++) {
				c.globalAlpha = random() * 0.9;
				c.fillRect(random() * 4096, random() * 724, i % 2 + 1, i % 2 + 1);
			}
			if (stage === 2) {
				const aurora = c.createLinearGradient(0, 330, 0, 680);
				aurora.addColorStop(0, '#96fcff00');
				aurora.addColorStop(0.79, '#8effcb');
				aurora.addColorStop(1, '#c5ffe38a');
				c.fillStyle = aurora;
				for (let i = 0; i < 4096; i += 2) {
					c.globalAlpha = 0.19 + random() * 0.18;
					c.fillRect(i, 330, 2, 299 + 44 * Math.sin(i * 0.009) + 14 * Math.cos(i * 0.02));
				}
			}
			c.globalAlpha = 1;
		}

		for (let i = 0; i < 68; i++) {
			const x = 610 + random() * 2900;
			const y = 520 + random() * 300;
			const size = 18 + random() * 75;
			if (Math.abs(x - sun) < disc + size && Math.abs(y - height) < disc) continue;
			c.globalAlpha = 0.4 + random() * 0.56;
			const cloud = new Path2D();
			for (let j = -2; j <= 2; j++) {
				const r = size * (0.7 - 0.15 * Math.abs(j) + random() * 0.27);
				const left = x + size * 0.56 * j;
				cloud.moveTo(left + r, y - 4);
				cloud.ellipse(left, y - 4, r, r * 0.85, 0, Math.PI, tau);
			}
			cloud.ellipse(x, y - 3, 2.1 * size, 4 + size * 0.1, 0, 0, tau);
			c.fillStyle = p.cloud;
			c.fill(cloud);
			c.globalAlpha *= 0.6;
			c.save();
			c.clip(cloud);
			c.fillStyle = p.shade;
			c.translate(10, 14);
			c.fill(cloud);
			c.restore();
			c.fillStyle = p.cloud;
			c.fillRect(x - size * 1.6, y + size * 0.25, size * 1.2, 2.5);
			c.fillRect(x + size * 0.65, y + size * 0.32, size * 1.7, 1.5);
		}

		// Two layers of folded rock with light on the left faces.
		for (let layer = 0; layer < 2; layer++) {
			c.globalAlpha = layer ? 0.8 : 0.4;
			for (let i = 0; i < 65; i++) {
				const x = i * 65;
				const peak = 805 - random() * (stage === 2 ? 124 : 64) + 25 * layer;
				const w = 85 + random() * 90;
				c.fillStyle = layer ? p.shade : p.ink;
				c.beginPath();
				c.moveTo(x - w, 858);
				c.lineTo(x - w * 0.3, peak + 20);
				c.lineTo(x, peak);
				c.lineTo(x + w, 858);
				c.fill();
				c.fillStyle = stage === 2 ? p.cloud : p.mist;
				c.beginPath();
				c.moveTo(x - w, 858);
				c.lineTo(x - w * 0.3, peak + 20);
				c.lineTo(x, peak);
				c.lineTo(x - 17, peak + 32);
				c.lineTo(x, peak + 27);
				c.fill();
			}
		}
	});
};

export const platformArt = function (stage: number, random: () => number) {
	const p = locationPalette(stage);
	return paintTexture(2048, 2048, function (c) {
		c.translate(1024, 1024);
		const ring = function (radius: number, width: number, color: string, dash = 0, gap = 0) {
			c.beginPath();
			c.arc(0, 0, radius, 0, tau);
			c.strokeStyle = color;
			c.lineWidth = width;
			c.setLineDash(dash ? [dash, gap] : []);
			c.stroke();
			c.setLineDash([]);
		};
		c.fillStyle = p.floor;
		c.fillRect(-1024, -1024, 2048, 2048);
		c.fillStyle = p.plate;
		for (let i = 0; i < 3; i++) {
			const inner = 285 + i * 210;
			const segments = 12 + i * 6;
			for (let j = 0; j < segments; j++) {
				const start = j * tau / segments;
				const end = start + tau / segments;
				c.beginPath();
				c.arc(0, 0, inner + 209, start, end);
				c.arc(0, 0, inner, end, start, true);
				c.closePath();
				c.globalAlpha = 0.2 + random() * 0.66;
				c.fill();
				c.lineWidth = 2;
				c.globalAlpha = 0.38;
				c.strokeStyle = p.ink;
				c.stroke();
			}
		}
		// Scrapes, fractures and mineral specks break up the broad flat surface.
		for (let i = 0; i < 720; i++) {
			c.save();
			c.translate(random() * 2048 - 1024, random() * 2048 - 1024);
			c.rotate(tau * random());
			c.strokeStyle = i % 3 ? p.ink : p.paint;
			c.globalAlpha = 0.08 + random() * 0.12;
			c.lineWidth = random() * 3 + 0.4;
			c.beginPath();
			c.moveTo(0, 0);
			for (let j = 1; j < 6; j++) c.lineTo(15 * j, (random() - 0.5) * (i % 2 ? 4 : 30));
			c.stroke();
			c.restore();
		}
		c.globalAlpha = 0.52;
		ring(270, 6, p.paint);
		ring(258, 2, p.paint);
		ring(235, 9, p.paint, 3, 9.3);
		ring(283, 10, p.ink, 84, 64.18);
		ring(691, 4, p.paint, 43, 14);
		ring(710, 3, p.paint);
		for (let i = 0; i < 12; i++) {
			c.rotate(tau / 12);
			c.fillStyle = p.paint;
			c.fillRect(-3, 700, 6, 62);
			for (let j = 0; j < 3; j++) {
				c.beginPath();
				const y = 305 + 24 * j;
				c.moveTo(-34, y + 12);
				c.lineTo(0, y);
				c.lineTo(34, y + 12);
				c.lineTo(34, y + 24);
				c.lineTo(0, y + 12);
				c.lineTo(-34, y + 24);
				c.fill();
			}
		}

		// Claw emblem in the center, cut through two interlocking arcs.
		c.save();
		c.rotate(0.37);
		c.fillStyle = p.paint;
		for (let i = -1; i <= 1; i++) {
			const left = i * 78;
			c.beginPath();
			c.moveTo(left + 20, -192 + i * i * 43);
			c.lineTo(left - 1, -24);
			c.lineTo(left + 12, -42);
			c.lineTo(left - 22, 188 - i * i * 40);
			c.lineTo(left - 43, -39);
			c.fill();
		}
		c.restore();

		c.globalAlpha = 1;
		ring(904, 172, p.ink);
		ring(914, 102, p.floor);
		ring(991, 46, p.rim, 48, 16.862);
		ring(968, 8, p.rim);
		ring(858, 8, p.rim);
		ring(925, 3, p.ink);
		ring(1021, 9, p.ink);
		c.textAlign = 'center';
		c.font = '900 37px sans-serif';
		for (let i = 0; i < 16; i++) {
			c.rotate(tau / 16);
			c.fillStyle = p.paint;
			c.fillText(i % 2 ? ('0' + (stage + 1)) : p.name, 0, 914);
			c.fillStyle = p.rim;
			c.fillRect(-156, 885, 10, 59);
			c.fillRect(-138, 885, 4, 59);
			c.fillRect(-41, 804, 82, 5);
			c.fillRect(-2, 758, 4, 47);
		}
		for (let i = 0; i < 25000; i++) {
			c.fillStyle = i % 2 ? p.ink : p.paint;
			c.globalAlpha = random() * 0.25;
			c.fillRect(random() * 2048 - 1024, random() * 2048 - 1024, random() * 3, random() * 3);
		}
	});
};
