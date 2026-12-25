import type { Kind } from './combat';

// Deck plans are horizontal pixel slices. Local +x is the bow, +y is starboard.
// Each plate stamps a chamfered rectangle onto a range of decks, inclusive.
const side = 72;
const half = side / 2;
const area = side * side;
const colors = {
	ink: '#131636',
	joint: '#313458',
	steel: '#637599',
	silver: '#a8c4da',
	ivory: '#fff5da',
	paint: '',
	window: '#ff9e24',
	light: '#fff991',
	ion: '#73faff',
};
type Material = keyof typeof colors;
const keys = Object.keys(colors);

const stack = function (height: number, center: number) {
	const layers = new Uint8Array(area * (height + 1));
	const plate = function (
		color: Material, x0: number, x1: number, y0: number, y1: number,
		bottom: number, top: number, bevel = 0,
	) {
		const pigment = keys.indexOf(color) + 1;
		for (let y = y0; y <= y1; y++) {
			const cut = Math.max(0, bevel - Math.min(y - y0, y1 - y));
			for (let z = bottom; z <= top; z++) {
				const offset = z * area + (y + half) * side + half;
				layers.fill(pigment, offset + x0 + cut, offset + x1 - cut + 1);
			}
		}
	};
	const mount = function (sign: number, lift = 0, recoil = 0): typeof plate {
		return function (color, x0, x1, y0, y1, bottom, top, bevel) {
			plate(color, x0 - recoil, x1 - recoil, sign > 0 ? y0 : -y1, sign > 0 ? y1 : -y0, bottom + lift, top + lift, bevel);
		};
	};
	return { plate, mount, layers, height, center };
};

const ship = function (heavy: boolean) {
	const model = stack(22, 8);
	const { plate, mount } = model;
	const beam = heavy ? 12 : 7;
	const battery: number[] = [];
	const edge = heavy ? 14 : 7;
	// Armoured keel, tapered prow and inset racing stripe.
	plate('joint', -23, 25, -beam, beam, 1, 6, 6);
	plate('steel', -22, 26, -beam, beam, 6, 7, 6);
	plate('ink', -22, 23, 1 - beam, beam - 1, 8, 8, 5);
	plate('paint', 5, 29, 1 - beam, beam - 1, 4, 10, beam - 2);
	plate('ivory', 9, 27, 2 - beam, beam - 2, 11, 12, beam - 3);
	plate('paint', 10, 28, -2, 2, 12, 12, 1);
	plate('light', 27, 29, -1, 1, 9, 10);
	plate('joint', 7, 9, -3, 3, 10, 12, 1);
	plate('silver', 5, 7, -4, 4, 11, 13, 2);

	for (const sign of [-1, 1]) {
		const arm = mount(sign);
		for (let y = 0; y < 4; y++) {
			arm('joint', 17 - y, 19 - y, y, y, 12, 12);
			arm('ivory', 16 - y, 17 - y, y, y, 12, 12);
		}
		if (heavy) {
			arm('joint', -19, 16, 9, 16, 2, 7, 3);
			arm('paint', -16, 13, 10, 16, 7, 9, 2);
			arm('ivory', -19, 13, 8, 10, 9, 10, 1);
			arm('paint', 13, 17, 7, 12, 10, 12, 2);
			arm('steel', -25, -12, 1, 8, 3, 12, 2);
			arm('ink', -27, -22, 1, 7, 4, 10, 1);
			arm('ion', -27, -27, 2, 6, 5, 9);
			arm('paint', -21, -10, 2, 7, 12, 13, 1);
		} else {
			// Swept, stepped nacelle struts.
			for (let i = 0; i < 5; i++) {
				arm('joint', -17 - i, 6 - 3 * i, 5 + i * 2, 6 + i * 2, 4, 7);
				arm('paint', -15 - i, 4 - 3 * i, 5 + i * 2, 6 + i * 2, 8, 8);
				arm('ivory', -3 - 3 * i, -1 - 3 * i, 5 + i * 2, 6 + i * 2, 9, 9);
			}
		}
		// Bow and stern chasers, clear of the drive nozzles.
		arm('steel', 23, 29, 4, 5, 6, 8);
		arm('window', 28, 29, 4, 5, 8, 8);
		arm('steel', -29, -20, 8, 9, 7, 9);
		arm('window', -29, -28, 8, 9, 8, 9);
		const y = heavy ? 13 : 15;
		arm('ink', -27, -17, y - 3, y + 3, 3, 9, 1);
		arm('ion', -27, -27, y - 2, y + 2, 4, 8);
		arm('steel', -24, -9, y - 4, y + 4, 2, 10, 3);
		arm('ivory', -23, -8, y - 3, y + 3, 9, 11, 2);
		arm('paint', -19, -9, y - 3, y + 3, 11, 12, 2);
		arm('window', -17, -16, y - 3, y + 3, 12, 12);
		arm('ink', -22, -21, y - 2, y + 2, 11, 11);
		arm('paint', -20, -12, y + 4, y + 4, 5, 9, 1);
		arm('light', -18, -15, y + 4, y + 4, 8, 8);
		arm('ink', 16, 23, beam - 3, beam - 1, 7, 9, 1);
		arm('window', 17, 21, beam - 1, beam - 1, 8, 8);
		// Broadside batteries have paired barrels on the larger hull.
		for (const x of heavy ? [-6, 2, 10] : [2, 10]) {
			for (const dx of heavy ? [-2, 1] : [0]) {
				arm('steel', x + dx, x + dx + 1, edge, edge + 7, 7, 9);
				arm('silver', x + dx, x + dx + 1, edge + 8, edge + 9, 7, 10);
				if (sign > 0) battery.push(x + dx + 0.5);
			}
			arm('joint', x - 3, x + 3, edge - 3, edge + 3, 8, 11, 2);
			arm('steel', x - 2, x + 2, edge - 2, edge + 2, 12, 12, 1);
			arm('window', x - 1, x + 1, edge + 1, edge + 1, 13, 13);
		}
	}
	// Command tower, amber wraparound bridge, mast and heat exchangers.
	plate('joint', -21, 3, -5, 5, 7, 11, 3);
	for (let x = -20; x < -10; x += 3) plate('steel', x, x, -3, 3, 12, 12);
	plate('ivory', -11, 4, -5, 5, 11, 14, 3);
	plate('ink', -9, 3, -4, 4, 15, 16, 2);
	plate('window', -5, 2, -4, 4, 16, 17, 2);
	plate('light', 1, 2, -2, 2, 17, 17);
	plate('paint', -10, -2, -4, 4, 17, 18, 2);
	plate('silver', -8, -7, -4, 4, 19, 19);
	if (heavy) {
		plate('joint', -9, -6, -7, 7, 19, 20);
		plate('ivory', -9, -6, -6, 6, 21, 21, 1);
		plate('window', -8, -7, -2, 2, 22, 22);
	}
	return { ...model, battery, edge };
};

const handPosition = function (step: number, kick: number) {
	return 1 - Math.round(step * 0.6) - kick;
};

const walker = function (heavy: boolean, pose: number, kick: number) {
	const model = stack(54, 26);
	const { mount } = model;
	// Six poses per stride. Retract the planted foot at travel speed while
	// the other knee comes through. Negative poses compress on touchdown.
	const phase = Math.max(0, pose - 1) / 6;
	const stepTime = phase % 1;
	const rise = Math.sin(Math.PI * stepTime);
	const bob = pose < 0 ? pose : Math.round(rise * 2);
	for (const sign of [-1, 1]) {
		const leg = mount(sign);
		const planted = sign === (phase < 1 ? 1 : -1);
		const swing = stepTime * stepTime * (3 - 2 * stepTime);
		const step = pose > 0 ? Math.round(10 - 20 * (planted ? stepTime : 1 - swing)) : sign * 5;
		const lift = planted ? 0 : Math.round(6 * rise);
		const knee = Math.round(step / 2) + lift + 2;
		// Feet, actuators, shin plates and knees.
		leg('ink', step - 6, step + 7, 5, 14, lift, lift + 3, 2);
		leg('steel', step - 5, step + 7, 5, 14, lift + 3, lift + 5, 2);
		leg('silver', step + 4, step + 7, 6, 13, lift + 5, lift + 6, 1);
		leg('joint', step - 4, step + 3, 6, 13, lift + 4, 12);
		leg('paint', step - 3, step + 4, 5, 14, lift + 7, 12 + lift, 2);
		leg('ivory', step - 4, step + 3, 7, 13, lift + 6, lift + 7, 1);
		leg('joint', knee - 5, knee + 3, 5, 13, 11 + lift, 17 + lift, 2);
		leg('ivory', knee + 2, knee + 5, 6, 12, 13 + lift, 17 + lift, 1);
		leg('steel', -4, knee + 2, 5, 11, 16 + lift, 23 + bob, 2);
		leg('ink', -5, 4, 3, 10, 21 + bob, 24 + bob, 2);

		// Shoulder servos and independently swinging arm cannons.
		const arm = mount(sign, bob, kick);
		const hand = handPosition(step, kick);
		const y = heavy ? 17 : 14;
		arm('joint', -4, 4, 7, y + 3, 30, 36, 2);
		arm('steel', hand - 5, hand + 4, y - 3, y + 3, 23, 32, 1);
		arm('ink', hand - 4, hand + 18, y - 3, y + 3, 22, 28, 2);
		arm('paint', hand - 3, hand + 8, y - 4, y + 4, 23, 30, 2);
		arm('silver', hand + 8, hand + 16, y - 2, y + 2, 25, 28);
		arm('ivory', hand + 5, hand + 7, y - 4, y + 4, 24, 30);
		arm('light', hand - 1, hand + 2, y + 4, y + 4, 27, 27);
		arm('steel', hand + 17, hand + 20, y - 3, y + 3, 22, 28, 1);
		arm('window', hand + 20, hand + 20, y - 2, y + 2, 24, 26);
		if (heavy) {
			arm('paint', -9, 9, 10, 24, 32, 42, 3);
			arm('ivory', -7, 7, 11, 23, 43, 44, 2);
			arm('ink', -4, 4, 24, 24, 34, 39, 1);
			arm('ivory', 2, 3, 24, 24, 34, 39);
			arm('window', -2, 0, 24, 24, 34, 39);
			arm('joint', -10, -9, 13, 21, 33, 39, 1);
			arm('window', -10, -10, 14, 20, 37, 38);
			arm('paint', -7, 7, 15, 19, 45, 45);
			arm('ink', 9, 10, 12, 22, 34, 41, 1);
			for (const socket of [13, 17, 21]) {
				arm('window', 11, 11, socket, socket + 1, 35, 37);
				arm('window', 11, 11, socket, socket + 1, 39, 40);
			}
		} else {
			arm('paint', -7, 6, 10, 18, 31, 38, 2);
			arm('ivory', -6, 5, 11, 17, 39, 40, 2);
			arm('ivory', -2, 0, 18, 18, 33, 37);
			arm('window', 2, 3, 18, 18, 33, 37);
			arm('steel', -10, -9, 12, 13, 34, 49);
			arm('window', -10, -9, 12, 13, 50, 50);
		}
	}
	const plate = mount(1, bob, kick);
	plate('joint', -5, 6, -7, 7, 20, 29, 3);
	plate('ivory', 4, 7, -6, 6, 22, 25, 1);
	plate('steel', -7, 7, -10, 10, 28, 37, 4);
	plate('paint', -7, 9, -10, 10, 32, 40, 3);
	plate('ink', 9, 10, -5, 5, 34, 36);
	plate('window', 10, 10, -4, 4, 35, 36);
	plate('light', 10, 10, -1, 1, 35, 36);
	plate('joint', -11, -7, -8, 8, 28, 42, 1);
	for (let y = -6; y < 7; y += 3) plate('silver', -11, -8, y, y, 43, 43);
	for (const sign of [-1, 1]) {
		const pack = mount(sign, bob, kick);
		pack('steel', -13, -10, 2, 7, 30, 41, 1);
		pack('paint', -14, -13, 2, 7, 33, 40, 1);
		pack('ink', -14, -14, 3, 6, 35, 38);
		pack('window', -14, -14, 4, 5, 35, 38);
	}
	plate('joint', -3, 7, -6, 6, 40, 46, 2);
	plate('window', 3, 8, -6, 6, 43, 46, 1);
	plate('light', 4, 5, -6, 6, 45, 46);
	plate('light', 8, 8, -1, 2, 45, 46);
	plate('ivory', -4, 8, -6, 6, 47, 50, 2);
	plate('paint', -4, 0, -6, 6, 44, 47, 1);
	plate('paint', -3, 7, -2, 2, 51, 51, 1);
	return model;
};

const shade = function (hex: string, scale: number, glow = 0) {
	const rgb = Number.parseInt(hex.slice(1), 16);
	return [
		((rgb >> 16) & 255) * scale + glow,
		((rgb >> 8) & 255) * scale + glow,
		(rgb & 255) * scale + glow + (1 - scale) * 26,
		255,
	];
};

const sheets = new Map<string, HTMLCanvasElement>();
const hulls = { frigate: ship(false), cruiser: ship(true) };

// Inverse-map a screen pixel into the rotated stacks, walking down from the top.
// The rounded source lookup keeps the pixel grid crisp and avoids seams at steep angles.
const raster = function (
	kind: Kind, color: string, pose: number, angle: number, pitch: number, kick: number,
) {
	const key = [kind, color, pose, angle, kick].join('/');
	const old = sheets.get(key);
	if (old) return old;
	const sheet = document.createElement('canvas');
	sheet.width = sheet.height = side;
	const ctx = sheet.getContext('2d');
	if (!ctx) return sheet;
	const model = kind === 'frigate' || kind === 'cruiser'
		? hulls[kind] : walker(kind === 'titan', pose, kick);
	const { layers, height, center } = model;
	const shades = Object.entries(colors).map(([name, hex]) => {
		const pigment = hex || color;
		const luminous = ['ion', 'window', 'light'].includes(name);
		return [shade(pigment, luminous ? 1 : 0.6), shade(pigment, luminous ? 1 : 0.82),
			shade(pigment, 1), shade(pigment, 1, 38)];
	});
	const frame = ctx.createImageData(side, side);
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	const rise = Math.sqrt(1 - pitch * pitch);
	const sun = Math.round(-cos) + side * Math.round(sin);
	const du = rise / pitch * sin;
	const dv = rise / pitch * cos;
	for (let py = 0; py < side; py++) {
		// Only visit slices whose rotated footprint can reach this row.
		const high = Math.min(height, Math.floor(center + (half - py + 33 * pitch) / rise));
		const low = Math.max(0, Math.ceil(center + (half - py - 33 * pitch) / rise));
		const startY = (py - half + (high - center) * rise) / pitch;
		for (let px = 0; px < side; px++) {
			const x = px - half;
			let u0 = half + x * cos + startY * sin;
			let v0 = half - x * sin + startY * cos;
			for (let z = high; z >= low; z--) {
				const u = Math.round(u0);
				const v = Math.round(v0);
				u0 -= du;
				v0 -= dv;
				if (u <= 0 || u >= side - 1 || v <= 0 || v >= side - 1) continue;
				const i = z * area + v * side + u;
				const material = layers[i];
				if (!material) continue;
				const outer = !layers[i + sun] || !layers[i + area * 2];
				const top = !layers[i + area];
				const light = top ? (layers[i + sun] ? 2 : 3) : (outer ? 1 : 0);
				const rgb = shades[material - 1]?.[light];
				if (rgb) frame.data.set(rgb, (py * side + px) * 4);
				break;
			}
		}
	}
	// Reserve 254 for the ink so it cannot spread beyond one pixel.
	const outline = [9, 12, 41, 254];
	for (let i = side; i < area - side; i++) {
		if (frame.data[i * 4 + 3] !== 255) continue;
		for (const edge of [i - side, i + side, i - 1, i + 1]) {
			if (frame.data[edge * 4 + 3] === 0) {
				frame.data.set(outline, edge * 4);
			}
		}
	}
	ctx.putImageData(frame, 0, 0);
	if (sheets.size >= 192) {
		const first = sheets.keys().next();
		if (!first.done) sheets.delete(first.value);
	}
	sheets.set(key, sheet);
	return sheet;
};

// Angle is clockwise in screen space. Correct for the projection before
// indexing the cached 3° steps so each nose follows its hex bearing.
const projection = function (kind: Kind, width: number, angle: number) {
	const space = kind === 'frigate' || kind === 'cruiser';
	const pitch = space ? 0.8 : 0.48;
	const bearing = Math.atan2(Math.sin(angle) / pitch, Math.cos(angle));
	const heading = Math.round(bearing * 60 / Math.PI) * Math.PI / 60;
	const scale = width / (kind === 'cruiser' ? 64 : 59);
	return { space, pitch, heading, scale };
};

// Forward-project gun tips with the same heading, pitch and recoil as the raster.
export const muzzleOffsets = function (
	kind: Kind, width: number, angle: number, kick: number, aim: number, broadside: boolean,
) {
	const { pitch, heading, scale } = projection(kind, width, angle);
	const cos = Math.cos(heading), sin = Math.sin(heading);
	const project = function (x: number, y: number, height: number) {
		return {
			x: (x * cos - y * sin) * scale,
			y: ((x * sin + y * cos) * pitch - height * Math.sqrt(1 - pitch * pitch)) * scale,
		};
	};
	if (kind === 'titan' || kind === 'scout') {
		// Firing stance has planted feet. The barrel recoils into the moving shoulder.
		return [-1, 1].map(sign => project(handPosition(sign * 5, kick) + 20 - kick, sign * (kind === 'titan' ? 17 : 14), -1));
	}
	if (broadside) {
		const { battery, edge } = hulls[kind];
		const side = Math.sin(aim - angle) > 0 ? 1 : -1;
		return battery.map(x => project(x, side * (edge + 9), 1));
	}
	const bow = Math.cos(aim - angle) > 0;
	return [-1, 1].map(sign => bow ? project(29, sign * 4.5, 0) : project(-29, sign * 8.5, 1));
};

export const drawUnit = function (
	ctx: CanvasRenderingContext2D, kind: Kind, color: string, x: number, y: number,
	width: number, angle: number, time: number, { walk = 0, kick = 0, altitude = 0, compression = 0 } = {},
) {
	const { space, pitch, heading, scale } = projection(kind, width, angle);
	const pose = space ? 0 : walk > 0 && walk < 4 ? 1 + Math.round(walk * 6) % 12 : -Math.round(compression * 3);
	const sprite = raster(kind, color, pose, heading, pitch, kick);
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(scale, scale);
	// Filter the tiny orbit markers to avoid flicker as they drift.
	ctx.imageSmoothingEnabled = width < 38;
	if (space) {
		const cos = Math.cos(heading);
		const sin = Math.sin(heading);
		const thrust = 8 + walk * 9 + Math.sin(time * 19) * 1.2;
		for (const port of kind === 'cruiser' ? [-13, -4, 4, 13] : [-15, 15]) {
			ctx.save();
			ctx.translate(-26 * cos - port * sin, (-26 * sin + port * cos) * pitch + 1);
			ctx.rotate(angle);
			const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, thrust * 1.45);
			glow.addColorStop(0, '#8fffff');
			glow.addColorStop(0.4, '#296eff9e');
			glow.addColorStop(1, '#3044ff00');
			ctx.fillStyle = glow;
			ctx.fillRect(-2 * thrust, -2 * thrust, 4 * thrust, 4 * thrust);
			ctx.fillStyle = '#45c7ff';
			ctx.fillRect(-thrust, -1, thrust, 2);
			ctx.fillRect(-thrust * 0.7, -2, thrust * 0.7, 4);
			ctx.fillStyle = '#e9ffff';
			ctx.fillRect(-thrust * 0.6, -1, thrust * 0.6, 2);
			ctx.restore();
		}
	} else {
		ctx.fillStyle = '#0c102883';
		ctx.beginPath();
		ctx.ellipse(0, 21, 18, 7, 0, 0, 2 * Math.PI);
		ctx.fill();
		ctx.translate(0, -altitude / scale);
	}
	ctx.drawImage(sprite, -half, -half);
	ctx.restore();
};
