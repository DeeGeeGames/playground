import { load, type Brush } from './paint';

const kinds = ['hound', 'ray', 'archer', 'brute', 'oni', 'seraph', 'eclipse'] as const;
export type Kind = typeof kinds[number];

interface Sheet {
	image: HTMLImageElement;
	flash: HTMLCanvasElement;
	columns: number;
	w: number;
	h: number;
}

const sheets = new Map<Kind, Sheet>();

export const loadFoes = async function() {
	await Promise.all(kinds.map(async function(kind) {
		const image = await load('foes/' + kind);
		const columns = kind === 'hound' || kind === 'ray' || kind === 'brute' ? 4 : 3;
		// Cache a silhouette at gameplay resolution. A beam can hit the whole
		// pack at once, so avoid running a brightness filter for each sprite.
		const flash = document.createElement('canvas');
		flash.width = image.naturalWidth / 2;
		flash.height = image.naturalHeight / 2;
		const c = flash.getContext('2d');
		if (!c) throw new Error('Cannot prepare enemy sprites');
		c.drawImage(image, 0, 0, flash.width, flash.height);
		c.globalCompositeOperation = 'source-in';
		c.fillStyle = '#fff4df';
		c.fillRect(0, 0, flash.width, flash.height);
		sheets.set(kind, { image, flash, columns, w: flash.width / columns, h: flash.height / 2 });
	}));
};

// The hound and ray use full cycles with an anticipation and attack key
// borrowed from the cycle. Other sheets reserve row two for the attack.
const frame = function(kind: Kind, phase: number, tell: number) {
	const cycle = phase - Math.floor(phase);
	if (kind === 'hound' || kind === 'ray') {
		if (!tell) return Math.floor(cycle * 8);
		if (kind === 'hound') return tell === 1 ? 0 : tell < 0.65 ? 4 : 5;
		return tell === 1 ? 3 : tell < 0.5 ? 1 : 0;
	}
	if (kind === 'brute') {
		if (!tell) return Math.floor(cycle * 4);
		if (tell === 1) return 7;
		return tell < 0.36 ? 4 : tell < 0.91 ? 5 : 6;
	}
	if (tell === 1) return 5;
	if (tell > 0) return tell < 0.4 ? 3 : 4;
	return Math.round(1 - Math.cos(cycle * Math.PI * 2));
};

export const drawFoe = function(c: Brush, kind: Kind, x: number, y: number, facing: number,
	phase: number, tell: number, hurt: number, tilt = 0) {
	const sheet = sheets.get(kind);
	if (!sheet) return;
	const { image, flash, columns, w, h } = sheet;
	const cel = frame(kind, phase, tell);
	const sx = cel % columns * w;
	const sy = Math.floor(cel / columns) * h;
	c.save();
	c.translate(x, y);
	c.rotate(tilt);
	// The drawings face left. Anchor each cel on the torso, with the boss
	// release point 65 world units forward along its firing direction.
	if (facing > 0) c.scale(-1, 1);
	c.drawImage(image, sx * 2, sy * 2, w * 2, h * 2, -w / 2, -h / 2, w, h);
	if (hurt > 0) {
		c.globalAlpha *= Math.min(1, hurt) * 0.88;
		c.drawImage(flash, sx, sy, w, h, -w / 2, -h / 2, w, h);
	}
	c.restore();
};
