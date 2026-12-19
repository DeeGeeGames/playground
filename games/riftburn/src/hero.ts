import { load, type Brush } from './paint';

// [row, first column, cel count]. Each cel is anchored on the torso,
// with planted boots 55 world units below it. Strikes connect on cel 4.
const clips = {
	guard: [0, 0, 8],
	run: [1, 0, 8],
	jump: [2, 0, 8],
	fly: [3, 0, 4],
	dash: [3, 4, 4],
	jab: [4, 0, 8],
	kick: [5, 0, 8],
	spin: [6, 0, 8],
	cast: [7, 0, 8],
	charge: [8, 0, 8],
	hurt: [9, 0, 4],
	fall: [9, 4, 4],
	down: [10, 0, 8],
	idle: [11, 0, 8],
} as const;
export type Pose = keyof typeof clips;

let sheet: HTMLImageElement | undefined;
export const loadHero = async function() {
	sheet = await load('hero/hero');
};

export const drawHero = function(c: Brush, x: number, y: number, facing: number, pose: Pose, phase: number) {
	if (!sheet) return;
	const [row, start, length] = clips[pose];
	const t = Math.min(1, Math.max(0, phase));
	const progress = pose === 'fly' ? 1 - Math.abs(t * 2 - 1) : t;
	const column = start + Math.min(length - 1, Math.floor(progress * length));
	c.save();
	c.translate(x, y);
	if (facing < 0) c.scale(-1, 1);
	c.drawImage(sheet, column * 320, row * 272, 320, 272, -80, -68, 160, 136);
	c.restore();
};
