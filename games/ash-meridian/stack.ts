import type { Frame } from './model';

// Original horizontal sprites. Each texel stores a paint index so both liveries
// can share the patterns, including the edge stripes and hot exhausts.
const ink = 1, iron = 2, alloy = 3, ivory = 4, enamel = 5, trim = 6, glass = 7, lamp = 8, ember = 9;
const ramp = function (a: number, b = a, c = b, d = c, e = d) {
	return [a, b, c, d, e];
};
const palette = function (enemy: boolean) {
	return [
		ramp(0),
		ramp(0x090e1d, 0x0d1426, 0x152031, 0x202d40, 0x425065),
		ramp(0x15192a, 0x252d45, 0x384960, 0x617080, 0x95a2a2),
		ramp(0x24304b, 0x40506b, 0x6e8395, 0x98b4bd, 0xd4dee0),
		enemy
			? ramp(0x412033, 0x673042, 0xa9474d, 0xe16455, 0xffb18d)
			: ramp(0x3c465b, 0x667a91, 0xa9b8bc, 0xe3e1ce, 0xfff8de),
		enemy
			? ramp(0x291e35, 0x37253c, 0x54405a, 0x8d6974, 0xd0aaa0)
			: ramp(0x683542, 0xb9592f, 0xe88a2a, 0xffb832, 0xffe491),
		enemy
			? ramp(0x763646, 0x9c4837, 0xed7335, 0xffb555, 0xffecab)
			: ramp(0x143851, 0x135369, 0x1a8898, 0x42d5d6, 0xb4ffea),
		enemy
			? ramp(0x491437, 0x9d1f35, 0xed3328, 0xff7050, 0xffc46b)
			: ramp(0x0c1d3f, 0x12396d, 0x0f6795, 0x0fc6ea, 0x9cffff),
		ramp(enemy ? 0xffc250 : 0x77ffff),
		ramp(0xff6136),
	];
};

const pitch = 68, center = pitch / 2;
const hipHeight = { kite: 22, adder: 21, rook: 25, anvil: 24, mortar: 21, crown: 28 };
const paint = function (frame: Frame, step: number, lost: number) {
	const slices = Array.from({ length: 68 }, () => new Uint8Array(pitch * pitch));
	// Coordinates are lateral, forward and height from the walking surface.
	const plate = function (paint: number, x: number, y: number, z: number, width: number, length: number, height: number, bevel = 0) {
		const left = Math.round(x - width / 2) + center;
		const back = Math.round(y - length / 2) + center;
		for (let h = 0; h < height; h++) {
			const layer = slices[z + h];
			if (!layer) continue;
			for (let i = 0; i < length; i++) {
				const cut = Math.max(0, bevel - Math.min(i, length - i - 1));
				const offset = (back + i) * pitch + left;
				layer.fill(paint, offset + cut, offset + width - cut);
			}
		}
	};
	const light = frame === 'kite';
	const striker = frame === 'adder';
	const skirmish = frame === 'rook';
	const artillery = frame === 'mortar';
	const assault = frame === 'crown';
	const heavy = assault || artillery || frame === 'anvil';
	const mass = light ? 0 : heavy ? (assault ? 3 : 2) : 1;
	const hip = hipHeight[frame];
	const stance = 6 + mass;
	const shoulder = hip + (assault ? 17 : heavy ? 14 : 12);
	const span = 12 + mass * 2;
	for (const side of [-1, 1]) {
		const foot = side * (stance + 1);
		if (lost & (side > 0 ? 4 : 8)) {
			plate(iron, foot, -1, hip - 2, 6, 6, 6, 2);
			plate(ember, foot, 2, hip - 1, 2, 1, 1);
			continue;
		}
		const reach = side * step * 4;
		const lift = reach < 0 ? 2 : 0;
		const tread = 6 + mass * 2;
		const ankle = light || artillery ? -4 : -1;
		const toe = side * 2 + ankle + reach;
		plate(ink, foot, toe + 2, lift, tread, 13 + mass, 2, 2);
		plate(iron, foot, toe + 2, lift + 2, tread, 12 + mass, 2, 2);
		for (const dx of [-1, 1]) {
			plate(alloy, foot + dx * 2, toe + 6, lift + 2, 3 + mass, 6 + mass, 3, 1);
			plate(ink, foot + dx * 2, toe + 6, lift + 4, 1, 3, 1);
		}
		plate(ink, foot, toe, lift + 3, tread - 1, 7, 5, 2);
		plate(iron, foot, toe, lift + 4, tread, 5, 3, 1);
		plate(trim, foot, toe + 4, lift + 5, 4, 2, 1);
		const knee = Math.round(hip * .64);
		const bend = 4 + side * 2 + reach * .5;
		// Inclined tibia with a piston, front greave and a separate knee block.
		for (let i = lift + 6; i < knee; i++) {
			const t = (i - 6 - lift) / (knee - 6 - lift);
			const y = toe * (1 - t) + bend * t;
			const width = 4 + mass * 2;
			plate(iron, foot, y, i, width, 6 + mass, 1, 1);
			plate(t < .45 ? alloy : ink, foot + side * 2, y - 4 - mass / 2, i, 2, 2, 1);
			plate(i === knee - 3 ? enamel : ivory, foot, y + 2, i, width + 1, 6 + Math.floor(3 * t), 1, 2);
			plate(ink, foot, y + 5, i, 1, 2, 1);
		}
		plate(ink, foot, bend, knee - 1, tread, 7, 6, 2);
		plate(iron, foot + side * (tread / 2), bend, knee, 2, 5, 4, 1);
		plate(alloy, foot + side * (tread / 2 + 1), bend, knee + 1, 1, 2, 2);
		plate(striker || assault ? enamel : ivory, foot, bend + 4, knee, tread - 1, 5, 6, 1);
		plate(iron, foot, bend + 6, knee + 1, 3, 2, 1);
		for (let i = knee + 4; i < hip + 3; i++) {
			const t = (i - knee - 4) / (hip - knee - 1);
			plate(iron, foot - side * t, bend * (1 - t) - 1, i, tread - 2, 7 + mass, 1, 1);
			plate(i > hip ? alloy : ink, foot, bend * (1 - t) + 3, i, 4 + mass, 4, 1, 1);
		}
		plate(ink, side * stance, -2, hip, tread, 8 + mass, 5, 2);
		plate(heavy ? ivory : enamel, foot + side, -1, hip + 2, tread - 2, 10, 5, 1);
		plate(iron, foot + side, 3, hip + 4, 4, 2, 1);
	}
	plate(iron, 0, -1, hip + 1, stance * 2, 10, 5, 2);
	plate(ink, 0, 0, hip + 4, 10 + mass * 2, 10, 6, 2);
	plate(alloy, 0, 0, hip + 6, 12 + mass * 2, 12, 2, 3);
	plate(iron, 0, 5, hip + 1, 7, 5, 5, 1);
	plate(enamel, 0, 8, hip + 3, 5, 1, 2);
	const chest = 14 + mass * 4;
	const nose = light ? 10 : striker ? 8 : 5;
	for (let z = hip + 8; z <= shoulder + 5; z++) {
		const inset = Math.min(4, Math.max(0, shoulder - z - 1, z - shoulder - 3));
		plate(iron, 0, -1, z, chest - inset, 13 + mass - inset, 1, 3);
		plate(ivory, 0, 3, z, chest - inset, 12 + mass - inset, 1, 3);
		plate(ink, 0, nose - inset, z, 9 + mass, 12, 1, 3);
		if (z <= shoulder) plate(enamel, 0, nose + 3 - inset, z, 7 + mass, 7, 1, 2);
	}
	for (const side of [-1, 1]) {
		const vent = side * (chest / 2 - 3);
		plate(iron, vent, -8, shoulder - 6, 6, 7, 12, 1);
		plate(ink, vent, -11, shoulder - 5, 5, 2, 9);
		for (let h = -4; h <= 2; h += 2) plate(alloy, vent, -12, shoulder + h, 4, 2, 1);
		plate(ember, vent, -12, shoulder - 3, 3, 1, 1);
		plate(ink, vent, 8, shoulder - 2, 4, 3 + mass, 5);
		for (let h = -2; h <= 2; h += 2) plate(iron, vent, 10 + mass / 2, shoulder + h, 4, 1, 1);
		plate(trim, vent, 7, shoulder + 3, 3, 3, 1);
		plate(lamp, vent, 8, shoulder + 3, 2, 2, 1);
		plate(ink, side * (span - 4), 0, shoulder - 3, 10, 8, 7, 2);
	}
	// Cab. Scout has an elongated, low canopy; brawler carries a recessed slit.
	const helmet = shoulder + (light || artillery ? 2 : striker ? 4 : 6);
	plate(iron, 0, nose, shoulder + 1, 10, 12, helmet - shoulder + 1, 3);
	plate(ink, 0, nose + 1, helmet, 11, 11, 5, 3);
	plate(glass, 0, nose + 4, helmet + 1, 10, 7, 3, 2);
	plate(lamp, 0, nose + 7, helmet + 2, 6, 1, 1);
	plate(ivory, 0, nose - 1, helmet + 3, 11, 12, 2, 3);
	plate(ivory, 0, nose - 2, helmet + 5, 7, 9, 1, 2);
	plate(enamel, 0, nose, helmet + 5, 3, 6, 1);
	if (assault || skirmish) {
		for (const side of [-1, 1]) {
			plate(enamel, side * 6, nose - 2, helmet, 2, 4, 7);
			plate(alloy, side * 6, nose - 3, helmet + 7, 1, 2, 5);
		}
	}
	const launcher = function (x: number, y: number, z: number, width: number, rows: number) {
		const w = width * 3 + 3;
		const h = rows * 3 + 3;
		plate(iron, x, y - 1, z - 1, w, 13, h + 2, 2);
		plate(enamel, x, y + 1, z, w + 2, 14, h, 2);
		plate(ivory, x, y, z + h, w - 1, 12, 2, 2);
		plate(ink, x, y + 8, z + 1, w - 2, 2, h - 2);
		plate(trim, x, y + 2, z + h + 1, w - 1, 2, 1);
		for (let i = 0; i < width; i++) {
			for (let j = 0; j < rows; j++) {
				plate(alloy, x + (i - (width - 1) / 2) * 3, y + 9, z + 2 + j * 3, 2, 1, 2);
				plate(ink, x + (i - (width - 1) / 2) * 3, y + 9, z + 3 + j * 3, 1, 1, 1);
			}
		}
	};
	const cannon = function (x: number, y: number, z: number, length: number, bore: number) {
		plate(ink, x, y, z, bore + 3, 13, bore + 3, 2);
		plate(iron, x, y, z + 1, bore + 5, 11, bore + 1, 2);
		plate(iron, x, y + length / 2, z + 1, bore + 1, length, bore + 1);
		plate(alloy, x, y + length / 2, z + bore + 1, bore - 1, length, 1);
		plate(ivory, x, y + 4, z, bore + 4, 9, bore + 4, 2);
		plate(enamel, x, y + 7, z, bore + 4, 2, bore + 4);
		plate(ink, x, y + length - 1, z, bore + 2, 6, bore + 3, 1);
		plate(iron, x, y + length - 3, z, bore + 2, 2, bore + 3);
		plate(alloy, x, y + length + 2, z + 1, bore, 1, bore + 1);
		plate(ink, x, y + length + 3, z + 2, bore - 1, 1, bore - 1);
	};
	for (const side of [-1, 1]) {
		const x = side * span;
		if (lost & (side > 0 ? 1 : 2)) {
			plate(iron, x - side * 3, 0, shoulder - 2, 5, 8, 6, 2);
			plate(ink, x, 0, shoulder, 2, 5, 2);
			plate(ember, x, 2, shoulder, 2, 2, 1);
			continue;
		}
		const top = shoulder + (assault ? 7 : light ? 4 : 6);
		const width = heavy ? 12 : light ? 7 : 10;
		plate(iron, x, 0, shoulder - 6, width - 1, 10, 10, 2);
		if (artillery) {
			launcher(x, -2, shoulder - 1, 4, 4);
		} else {
			plate(enamel, x, 0, shoulder - 1, width + 1, 13 + mass, top - shoulder, 3);
			plate(enamel, x, 0, top - 1, width - 1, 11 + mass, 2, 2);
			plate(ivory, x - side * 2, 0, top, 3, 11 + mass, 1);
			plate(iron, x, -3, top + 1, width - 3, 5, 1, 1);
			for (const y of [-4, -2]) plate(ink, x, y, top + 1, width - 5, 1, 1);
			plate(ivory, x, 6 + mass / 2, shoulder + 1, 5, 2, 3);
			plate(ink, x, 7 + mass / 2, shoulder + 2, 3, 1, 1);
		}
		const low = shoulder - (heavy ? 11 : 9);
		plate(ink, x, 1, low, width - 3, 7, 7, 2);
		if (light) {
			plate(trim, x, -6, shoulder + 1, 4, 10, 4, 1);
			for (let i = 0; i < 10; i++) plate(i < 2 ? iron : ivory, x + side * i, -7 - i, shoulder + 2 + i, 3, 8 - Math.floor(i / 2), 2, 1);
			cannon(x, 4, low, 12, 2);
		} else if (assault || (side === -1 && !artillery)) {
			cannon(x, 5, low - 1, assault ? 21 : striker ? 22 : skirmish ? 15 : 16, assault ? 6 : heavy ? 7 : 4);
		} else if (striker) {
			launcher(x + 1, 4, low - 2, 2, 2);
		} else {
			plate(ivory, x, 5, low - 1, width - 2, 10, 8, 2);
			plate(trim, x, 7, low + 2, width - 2, 5, 2, 1);
			plate(iron, x, 7, low - 6, width - 4, 7, 6, 2);
			for (let i = 0; i < 3; i++) plate(ink, x, 10, low - 6 + i * 2, width - 5, 1, 1);
		}
		if (skirmish) {
			plate(iron, side * 7, -10, hip + 6, 8, 8, 17, 2);
			plate(ivory, side * 7, -10, hip + 10, 9, 9, 10, 2);
			plate(trim, side * 7, -10, hip + 11, 9, 9, 2, 2);
			plate(ember, side * 7, -10, hip + 5, 6, 6, 1, 1);
		}
		if (assault) {
			cannon(side * 10, -5, shoulder + 6, 22, 4);
		}
	}
	if (skirmish && !(lost & 1)) launcher(14, -2, shoulder + 5, 2, 2);
	if (frame === 'anvil' && !(lost & 1)) {
		plate(iron, 19, 11, hip - 1, 13, 5, 20, 2);
		plate(ivory, 19, 13, hip, 12, 6, 18, 2);
		plate(enamel, 19, 16, hip + 11, 10, 2, 5);
		plate(iron, 19, 16, hip + 2, 3, 2, 8);
	}
	if (!assault && !artillery) {
		plate(iron, -6, -5, shoulder + 5, 2, 2, 5);
		plate(alloy, -6, -5, shoulder + 10, 1, 1, 8);
		plate(lamp, -6, -5, shoulder + 18, 1, 1, 1);
	}
	return slices;
};

export const spriteSize = 92;
export const baseLine = 77;
const cache = new Map<string, HTMLCanvasElement>();

// Project each slice with nearest-neighbour samples. The one-texel overlap
// seals diagonal seams. Lighting is read from adjacent texels on each plate.
export const stacked = function (frame: Frame, enemy: boolean, facing = 1.05, step = 0, twist = 0, lost = 0) {
	const key = [frame, enemy, facing, step, twist, lost].join('/');
	const cached = cache.get(key);
	if (cached) return cached;
	const sprite = document.createElement('canvas');
	sprite.width = sprite.height = spriteSize;
	const ctx = sprite.getContext('2d');
	if (!ctx) throw new Error('Could not draw chassis');
	const pixels = ctx.createImageData(spriteSize, spriteSize);
	const colors = palette(enemy);
	const stack = paint(frame, step, lost);
	const fill = function (index: number, color: number) {
		pixels.data[index * 4] = color >> 16;
		pixels.data[index * 4 + 1] = color >> 8 & 255;
		pixels.data[index * 4 + 2] = color & 255;
		pixels.data[index * 4 + 3] = 255;
	};
	const heroView = !Number.isInteger(facing);
	stack.forEach(function (layer, z) {
		const direction = facing + (z >= hipHeight[frame] + 7 ? twist : 0);
		// Splay the two profile poses slightly toward camera so receivers and
		// both legs stay distinct on a 50 px tile. The heading pip is exact.
		const profile = direction % 3 === 0 ? Math.cos(direction * Math.PI / 3) * .27 : 0;
		const a = direction * Math.PI / 3 - Math.PI / 2 + profile;
		const c = Math.cos(a), s = Math.sin(a);
		const above = stack[z + 1];
		for (let k = 0; k < layer.length; k++) {
			const paintId = layer[k];
			if (!paintId) continue;
			const x = k % pitch - center, y = Math.floor(k / pitch) - center;
			const dx = Math.round(x * c - y * s) + spriteSize / 2;
			const dy = Math.round((x * s + y * c) * (heroView ? .34 : .52) - z * (heroView ? 1 : .89)) + baseLine - 1;
			const nx = Number(!layer[k + 1]) - Number(!layer[k - 1]);
			const ny = Number(!layer[k + pitch]) - Number(!layer[k - pitch]);
			const light = (ny * s - nx * c) + .32 * (ny * c + nx * s);
			const level = (above?.[k] ? 1.6 : 3.35) + light * 1.3 - (stack[z + 4]?.[k - 1] ? .55 : 0);
			const color = colors[paintId]?.[Math.max(0, Math.min(4, Math.round(level)))] ?? 0;
			const i = dy * spriteSize + dx;
			fill(i, color);
			fill(i + 1, color);
			fill(i + spriteSize, color);
			fill(i + spriteSize + 1, color);
		}
	});
	for (let i = 0; i < spriteSize * spriteSize; i++) {
		if (pixels.data[i * 4 + 3] !== 255) continue;
		for (const j of [i - 1, i + 1, i - spriteSize, i + spriteSize]) {
			if (pixels.data[j * 4 + 3] === 0) {
				fill(j, 0x080e1c);
				pixels.data[j * 4 + 3] = 254;
			}
		}
	}
	ctx.putImageData(pixels, 0, 0);
	// Bound the number of directional, gait, twist and amputated poses
	// retained over a long career.
	const oldest = cache.keys().next().value;
	if (cache.size >= 160 && oldest) cache.delete(oldest);
	cache.set(key, sprite);
	return sprite;
};

const portraits = new Map<string, string>();
export const portrait = function (frame: Frame, enemy = false, facing = 1.05) {
	const key = [frame, enemy, facing].join('/');
	const cached = portraits.get(key);
	if (cached) return cached;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 72;
	const ctx = canvas.getContext('2d');
	if (!ctx) return '';
	ctx.drawImage(stacked(frame, enemy, facing), -10, -11);
	const url = canvas.toDataURL();
	portraits.set(key, url);
	return url;
};
