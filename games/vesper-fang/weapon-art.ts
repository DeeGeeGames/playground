import type { Weapon } from './contract';
import { Ink, black, gold, ivory } from './ink';
import { katana } from './rig';

export const edge = { katana: '#48f9ff', twins: '#ffaf42', glaive: '#5dffd0' };

// The blade points along +X, with the grip at the origin. Use the same
// lacquer, inlay and blade profiles at both combat and armoury scale.
const sword = function(p: Ink, color: string) {
	katana(p, 0, 0, 0, color);
	p.shape('#a53b37', 'M-14 -2 L-10 0 -14 2Z M-6 -2 L-3 0 -6 2 -9 0Z M1 -2 L4 0 1 2 -2 0Z');
	p.shape(ivory, 'M-17 -2H-15V2H-17Z M10 -7L12 -9 14 -6 12 -5Z M15 -2L20 -1 15 0Z');
	p.shape('#177d9f', 'M21 2 Q32 -2 44 1 Q34 1 31 3Z M37 2 Q44 -1 54 0Z');
	p.shape(color, 'M12 -4 L15 0 12 4 9 0Z', black, .8);
	p.dot(12, 0, 1, ivory);
};

const knife = function(p: Ink, color: string) {
	p.shape(black, 'M-12 -3L11 -3 11 3 -12 3Z', black);
	p.shape('#e34426', 'M-11 -2L-7 0 -11 2Z M-7 -2L-3 0 -7 2Z M4 -2L8 0 4 2Z');
	p.shape(gold, 'M-17 0L-12 -5 -9 -3 -9 3 -12 5Z', black, 1.2);
	p.dot(-12, 0, 1.6, '#a42a2c');
	p.shape('#993521', 'M8 -4L26 -8 22 -4 38 -6 34 -3 Q51 -4 56 -15 Q54 5 36 8 Q23 11 10 6Z', black, 2);
	p.shape(color, 'M12 0 L24 -4 22 -1 36 -3 33 0 Q49 -2 56 -15 Q53 7 31 8 L12 6Z');
	p.shape(ivory, 'M13 4 Q43 12 56 -15 Q53 6 35 8 Q22 9 13 6Z');
	p.shape('#dc4524', 'M14 2L27 0 24 2 33 1 29 4Z');
	p.shape(gold, 'M5 -6 L3 -12 15 -7 14 -1 20 2 13 6 7 11 1 9 6 5 7 0Z', black, 1.4);
	p.shape('#a32b29', 'M4 -10L12 -5 10 3 5 8 8 2Z');
	p.shape(black, 'M5 0L10 -5 16 0 10 5Z');
	p.shape(color, 'M7 0L10 -3 14 0 10 3Z');
	p.shape(ivory, 'M3 -11L14 -7 11 -6Z M7 0L10 -3 11 0Z');
};

const polearm = function(p: Ink, color: string) {
	p.shape('#193854', 'M-46 -3L91 -3 91 3 -46 3Z', black, 2.2);
	p.shape('#89cabd', 'M-46 -2H84V-1H-46Z');
	p.shape(black, 'M-39 -3H14V3H-39Z M41 -3H73V3H41Z');
	for (const x of [-38, -29, -20, -11, 3, 42, 51, 60]) {
		p.part(x, 0);
		p.shape('#3c7280', 'M0 -3H4L8 3H4Z');
		p.end();
	}
	p.shape(gold, 'M-58 0L-45 -6 -40 -4 -40 4 -45 6Z M-37 -4H-34V4H-37Z M11 -4H15V4H11Z M38 -4H42V4H38Z M66 -4H71V4H66Z', black, 1.2);
	p.shape(color, 'M-56 0L-45 -3 -42 0 -45 3Z');
	p.shape('#c12036', 'M77 3Q66 17 50 14L54 11 36 12Q58 2 71 0Z', black);
	p.shape('#ff6341', 'M74 1Q66 11 44 11L60 6Z');
	p.shape('#12515a', 'M77 -7L93 -9 100 -5Q127 -5 148 -26Q138 7 103 10L79 7Z', black, 2.4);
	p.shape(color, 'M84 -2L101 1 96 -3Q124 -1 148 -26Q138 7 103 10L83 7Z');
	p.shape(ivory, 'M84 5Q125 10 148 -26Q138 7 103 10L83 7Z');
	p.shape('#0a7575', 'M95 3Q111 4 121 -3L118 1 129 -4Q111 8 95 3Z');
	p.shape(gold, 'M70 -5L76 -5 69 -16 89 -9 95 -2 88 2 92 11 79 8 71 15 74 5 70 5Z', black, 1.6);
	p.shape('#a65133', 'M73 -13L89 -7 92 -3 84 1 90 9 78 5Z');
	p.shape(black, 'M71 0L80 -8 91 -2 81 6Z');
	p.shape(color, 'M75 0L80 -5 87 -2 81 4Z');
	p.shape(ivory, 'M72 -14L87 -9 82 -8Z M75 0L80 -5 82 -2Z M72 13L75 5 78 7Z');
};

export const blades = { katana: sword, twins: knife, glaive: polearm };

const gleam = function(p: Ink, x: number, y: number, phase: number) {
	const size = .5 + .48 * Math.cos(phase);
	p.part(x, y, .38, size);
	p.shape(ivory, 'M0 -8L1 -1 11 0 1 1 0 8 -1 1 -11 0 -1 -1Z');
	p.end();
};

export const drawWeapon = function(ctx: CanvasRenderingContext2D, weapon: Weapon, time: number) {
	const p = new Ink(ctx);
	const color = edge[weapon];
	const phase = time * 3;
	p.part(160, 72 + 2 * Math.sin(phase));
	ctx.lineJoin = 'round';
	const show = function(x: number, y: number, angle: number, size: number, offset = 0) {
		p.part(x, y, angle, size);
		blades[weapon](p, color);
		if (weapon === 'katana') gleam(p, 22, 2, phase);
		else if (weapon === 'glaive') gleam(p, 120, 5, phase);
		else gleam(p, 46, 2, phase + offset);
		p.end();
	};
	if (weapon === 'katana') show(-89, 37, -.29, 2.55);
	else if (weapon === 'glaive') show(-56, 34, -.28, 1.4);
	else {
		show(-93, 2, -.21, 2.35);
		show(4, 39, -.21, 2.35, 2.8);
	}
	p.end();
};
