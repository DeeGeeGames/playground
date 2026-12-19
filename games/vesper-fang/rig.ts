import { type Ink, black, gold, ivory, clamp } from './ink';

export const leg = function(p: Ink, x: number, y: number, footX: number, footY: number, cloth: string, plate: string, cuff: string) {
	const dx = footX - x;
	const dy = footY - y;
	const distance = Math.max(1, Math.hypot(dx, dy));
	const bend = Math.sqrt(Math.max(1, 25 * 25 - distance * distance / 4)) / distance;
	const kneeX = x + dx * 0.52 + dy * bend;
	const kneeY = y + dy * 0.52 - dx * bend;
	p.bone(x, y, kneeX, kneeY, 24);
	p.shape(cloth, 'M-8 -5 L7 -6 11 10 7 24 0 28 -7 24 -11 15 Z', black, 2);
	p.shape('#07092383', 'M-9 1 L2 18 -2 14 4 25 -6 23 -10 13 Z');
	p.shape(plate, 'M6 -3 L10 9 6 18 7 9 3 12 Z');
	p.end();
	p.bone(kneeX, kneeY, footX, footY, 23);
	p.shape(black, 'M-8 -2 L8 -3 6 12 4 24 -5 24 -7 9Z', black);
	p.shape(plate, 'M-5 0 L8 -2 4 18 2 13 -3 16Z');
	p.shape(cuff, 'M-7 1 L9 -3 8 0 -7 4 Z M-5 15 L5 12 5 14 -5 17Z');
	p.end();
	p.part(footX, footY, clamp((-footY - 5) / 16) * 0.6);
	p.shape(black, 'M-6 -3 L3 -4 8 0 13 1 14 4 -6 4 Z', black, 1);
	p.shape(plate, 'M-2 1 L3 -3 9 1Z');
	p.shape(cuff, 'M-6 3 L13 3 13 4 -6 4 Z');
	p.end();
};

export const arm = function(p: Ink, x: number, y: number, handX: number, handY: number, cloth: string, plate: string, trim: string, elbow = 1) {
	const dx = handX - x;
	const dy = handY - y;
	const distance = Math.max(1, Math.hypot(dx, dy));
	const bend = elbow * Math.sqrt(Math.max(0, 17 * 17 - distance * distance / 4)) / distance;
	const elbowX = x + dx / 2 - dy * bend;
	const elbowY = y + dy / 2 + dx * bend;
	p.bone(x, y, elbowX, elbowY, 17);
	p.shape(cloth, 'M-7 -4 Q0 -11 7 -2 L9 9 7 20 -9 18 -7 9Z', black, 2);
	p.shape('#07092399', 'M-7 1 L4 13 2 8 8 19 -9 17 Z');
	p.end();
	p.bone(elbowX, elbowY, handX, handY, 17);
	p.shape(black, 'M-7 -2 L7 -4 4 18 -4 18Z', black);
	p.shape(plate, 'M-6 -2 L6 -3 4 11 -3 13Z');
	p.shape(trim, 'M-7 -2 L7 -4 7 -1 -7 1Z M-5 11 L5 9 5 11 -5 13 Z');
	p.shape('#07092366', 'M-6 1 L4 9 -3 11 Z');
	p.end();
	p.dot(handX, handY, 5, black);
};

export const katana = function(p: Ink, x: number, y: number, angle: number, color: string, scale = 1) {
	p.part(x, y, angle, scale);
	p.shape(black, 'M-17 -3 L13 -3 14 3 -17 3Z', black);
	p.shape(gold, 'M-18 -3 L-14 -3 -14 3 -18 3Z M-12 0 L-9 -2 -6 0 -9 2Z M5 0 L8 -2 11 0 8 2Z');
	p.shape(gold, 'M9 -7 L12 -10 15 -7 14 8 10 10 9 5Z', black);
	p.shape(color, 'M14 -3 Q64 -1 94 -10 Q89 -3 76 0 Q49 5 14 4Z', black);
	p.shape('#12304a', 'M14 -3 Q58 -1 94 -10 Q66 0 14 0Z');
	p.shape(ivory, 'M14 2 Q74 3 94 -10 Q89 -3 76 0 Q49 6 14 4Z');
	p.shape(gold, 'M14 -3 L21 -2 21 4 14 4 Z');
	p.shape('#fff', 'M66 -2 L69 -9 69 -3 78 -4 70 -1 68 5 68 0 59 0Z');
	p.end();
};
