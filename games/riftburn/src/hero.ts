import { clamp, stand, type Run } from './model';
import { casting, dashTilt, windupCel } from './motion';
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
let dash: HTMLImageElement | undefined;
let rush: HTMLImageElement | undefined;
let turns: HTMLImageElement | undefined;
let aerial: HTMLImageElement | undefined;
let cast: HTMLImageElement | undefined;
let overhead: HTMLImageElement | undefined;
let downward: HTMLImageElement | undefined;
export const loadHero = async function () {
	[sheet, dash, rush, turns, aerial, cast, downward, overhead] = await Promise.all([
		load('hero/hero'),
		load('hero/dash'),
		load('hero/rush'),
		load('hero/turn'),
		load('hero/aerial'),
		load('hero/cast'),
		load('hero/downward'),
		load('hero/overhead'),
	]);
};

const cel = function (c: Brush, image: HTMLImageElement | undefined, column: number, row: number, height = 272) {
	if (image) c.drawImage(image, column * 320, row * height, 320, height, -80, -height / 4, 160, height / 2);
};

const drawBase = function (c: Brush, pose: keyof typeof clips, phase: number) {
	const [row, start, length] = clips[pose];
	const t = clamp(phase, 0, 1);
	const progress = pose === 'fly' ? 1 - Math.abs(t * 2 - 1) : t;
	cel(c, sheet, start + Math.min(length - 1, Math.floor(progress * length)), row);
};

const drawDash = function (c: Brush, dy: number, phase: number, y: number) {
	if (Math.abs(dy) < dashTilt) return drawBase(c, 'dash', phase);
	if (dy > 0 && y === stand) return drawBase(c, 'jump', 1);
	const row = phase < 0.15 ? 0 : phase < 0.32 || Math.abs(dy) < 0.83 ? 1 : phase < 0.85 ? 2 : 3;
	cel(c, dash, dy > 0 ? 1 : 0, row, 320);
};

export const afterimage = function (c: Brush, x: number, y: number, facing: number, dy = 0, phase = 0.6) {
	c.save();
	c.translate(x, y);
	c.scale(facing, 1);
	drawDash(c, dy, phase, y);
	c.restore();
};

const airJab = [0, 0, 1, 2, 2, 1, 3, 3];
const airKick = [4, 4, 5, 6, 6, 5, 7, 0];
const airGuard = [0, 1, 2, 3, 4];
const airCharge = [0, 2, 3, 4, 5, 6, 7];
const sequence = function (c: Brush, row: number, frames: number[], phase: number) {
	const step = clamp(Math.floor(phase * frames.length), 0, frames.length - 1);
	cel(c, aerial, frames[step] ?? 0, row);
};

export const drawHero = function (c: Brush, p: Run['p'], pose: Pose, phase: number, t: number) {
	const air = p.y < stand;
	const windup = pose === 'dash' && windupCel(p);
	if (windup && rush) {
		c.scale(p.facing, 1);
		// Each cel already matches its size on the canvas. Keep the outlines crisp as the camera moves.
		c.imageSmoothingEnabled = false;
		return c.drawImage(rush, windup.column * 200, air ? 170 : 0, 200, 170, -80, -68, 160, 136);
	}
	const retract = pose === 'cast' && p.cast === 0.5 && p.turn * p.facing < 0;
	if (p.turn !== p.facing && !retract && pose !== 'down' && !p.fall) {
		cel(c, turns, Math.round((p.turn + 1) * 3.5), air ? 1 : 0);
		return;
	}
	const facing = retract ? -p.facing : p.facing;
	c.scale(facing, 1);
	if (pose === 'dash' && p.dash) return drawDash(c, p.dash.direction.y, phase, p.y);
	if (pose === 'cast') {
		if (p.cast < 0.5 || (p.cast === 0.5 && Math.abs(p.castAngle) < 0.55)) {
			if (air) cel(c, aerial, p.cast < 0.5 ? 0 : 1, 1);
			else drawBase(c, 'cast', p.cast * 0.58);
			return;
		}
		const frame = casting(p, p.cast === 0.5 ? p.castAngle * 0.5 : p.castAngle);
		if (frame.front) {
			if (frame.column === 2) c.scale(facing, 1);
			return cel(c, p.castAngle > 0 ? downward : overhead, frame.column, frame.flying ? 1 : 0, 320);
		}
		cel(c, cast, frame.column, frame.flying ? 1 : 0, 320);
		return;
	}
	if (air) {
		if (pose === 'spin') {
			if (phase < 0.125) return cel(c, aerial, 4, 1);
			if (phase >= 0.75) return cel(c, aerial, phase < 0.875 ? 7 : 0, 1);
		}
		if (pose === 'jab' || pose === 'kick') return sequence(c, 1, pose === 'jab' ? airJab : airKick, phase);
		if (pose === 'guard' || pose === 'charge') return sequence(c, 0, pose === 'guard' ? airGuard : airCharge, phase);
		if (pose === 'fly' && Math.hypot(p.vx, p.vy) < 122) {
			return cel(c, aerial, Math.round(1 - Math.cos(t * 6)), 0);
		}
	}
	drawBase(c, pose, phase);
};
