import { load, type Brush } from './paint';

const enemies = ['hound', 'ray', 'archer', 'brute'] as const;
const bosses = ['oni', 'seraph', 'eclipse'] as const;
const kinds = [...enemies, ...bosses] as const;
export type Kind = typeof kinds[number];

interface Sheet {
	image: HTMLImageElement;
	flash: HTMLCanvasElement;
	columns: number;
	w: number;
	h: number;
}

const atlases = [...kinds, 'turn', 'boss-turn'] as const;
const sheets = new Map<typeof atlases[number], Sheet>();

export const loadFoes = async function() {
	await Promise.all(atlases.map(async function(kind) {
		const image = await load('foes/' + kind);
		const columns = kind === 'turn' ? 2 : kind === 'hound' || kind === 'ray' || kind === 'brute' ? 4 : 3;
		const rows = kind === 'turn' ? enemies.length : kind === 'boss-turn' ? bosses.length : 2;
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
		sheets.set(kind, { image, flash, columns, w: flash.width / columns, h: flash.height / rows });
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

export const drawFoe = function(c: Brush, kind: Kind, x: number, y: number, turn: number,
	phase: number, tell: number, hurt: number, tilt = 0) {
	// Turn sheets start face-on. The last step returns to the animated
	// side view. Bosses have an extra drawing between front and profile.
	const index = kinds.indexOf(kind);
	const boss = index >= enemies.length;
	const steps = boss ? 3 : 2;
	const angle = Math.round(Math.abs(turn) * steps);
	const turning = angle < steps;
	const sheet = sheets.get(turning ? (boss ? 'boss-turn' : 'turn') : kind);
	if (!sheet) return;
	const { image, flash, columns, w, h } = sheet;
	const row = boss ? index - enemies.length : index;
	const cel = turning ? row * columns + angle : frame(kind, phase, tell);
	const sx = cel % columns * w;
	const sy = Math.floor(cel / columns) * h;
	c.save();
	c.translate(x, y);
	c.rotate(tilt);
	// The drawings face left. Anchor each cel on the torso, with the boss
	// release point 65 world units forward along its firing direction.
	if (turn > 0 && angle > 0) c.scale(-1, 1);
	c.drawImage(image, sx * 2, sy * 2, w * 2, h * 2, -w / 2, -h / 2, w, h);
	if (hurt > 0) {
		c.globalAlpha *= Math.min(1, hurt) * 0.88;
		c.drawImage(flash, sx, sy, w, h, -w / 2, -h / 2, w, h);
	}
	c.restore();
};
