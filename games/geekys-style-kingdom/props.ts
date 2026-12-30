import { bow, gloss, heart, oval, place, shape, star, wand, type Pen } from './ink';
import { drawAnimal } from './critters';
import { drawDress } from './wardrobe';
import { teas } from './looks';

export const cup = function(c: Pen, color: string, fill: number, time = 0) {
	shape(c, 'M41 -17 C98 -43 87 18 42 11', '', 14);
	shape(c, 'M41 -17 C98 -43 87 18 42 11', '', 8, '#ffdb71');
	oval(c, 0, 31, 28, 8, '#ffba45', 3);
	shape(c, 'M-54 -22 Q-54 32 0 32 Q54 32 54 -22Z', gloss(c, -8, 30, '#fff9e3', '#ffd9e4', '#db79b5'), 3.5);
	oval(c, 0, -22, 54, 13, '#ffd358', 3);
	oval(c, 0, -22, 49, 9, '#c8867a');
	if (fill > 0) {
		oval(c, 0, -17 - 4 * fill, 47 * Math.sqrt(fill), 8 * fill, color);
		oval(c, -17 * fill, -19 - 4 * fill, 12 * fill, 2 * fill, '#ffe8b7');
		for (let i = 0; i < 3; i++) {
			const a = (time * .53 + i * .34) % 1;
			place(c, Math.sin(time * 3 + i) * 7 + i * 17 - 17, -36 - a * 60, a * .65 + .3);
			c.globalAlpha *= (1 - a) * fill * .75;
			shape(c, 'M0 0 C-23 -19 15 -22 0 -44', '', 7, 'white');
			c.restore();
		}
	}
	heart(c, 0, 6, 13, color);
	star(c, -31, 2, 6, '#ffab3f');
	star(c, 31, 2, 6, '#ffab3f');
};
export const pot = function(c: Pen, color: string) {
	shape(c, 'M-61 -26 C-147 -81 -139 29 -69 39', '', 22);
	shape(c, 'M-61 -26 C-147 -81 -139 29 -69 39', '', 15, '#ffcc60');
	shape(c, 'M48 21 C90 27 74 -46 121 -39 Q104 -36 106 -14 Q100 42 44 50', '#ffeedc', 4);
	shape(c, 'M98 -26 Q104 -37 122 -39', '', 6, '#ffb323');
	oval(c, 0, 59, 48, 10, '#fdc944', 4);
	oval(c, 0, 6, 76, 55, gloss(c, -41, 60, '#fffaf3', '#ffefd4', '#f58eab'), 4);
	shape(c, 'M-65 -17 Q0 23 65 -17 M-60 33 Q0 67 60 33', '', 5, '#fbb025');
	oval(c, 0, -42, 50, 18, color, 4);
	oval(c, 0, -50, 33, 9, '#fff6c9');
	heart(c, 0, -64, 17, color);
	place(c, 0, 0, .69);
	bow(c, color);
	c.restore();
};
export const cakeStand = function(c: Pen) {
	// The rear of the cloth falls behind the porcelain, with a scalloped gold trim.
	shape(c, 'M-302 6 Q-303 118 -321 188 Q-282 255 -212 225 Q-153 286 -83 247 Q0 294 83 247 Q153 286 212 225 Q282 255 321 188 Q303 118 302 6Z', gloss(c, 0, 246, '#8c214d', '#df5279', '#ff97a6'), 5);
	for (let j = -4; j <= 4; j++) {
		place(c, j * 66, 46 - 1.8 * j * j, 1, -.021 * j);
		shape(c, 'M-25 3 Q-12 84 -18 176 Q-3 193 12 171 L20 0', '#ffccab5c');
		shape(c, 'M-35 0 Q-34 83 -26 147 L-13 61 L-6 124 L0 0', '#84244959');
		shape(c, 'M-34 85 Q0 152 34 85 M-34 90 Q0 166 34 90', '', 3, '#ffd16c');
		star(c, 0, 143, 15, '#fff4bc', 1);
		c.restore();
	}
	oval(c, 0, 18, 303, 68, '#a44464', 4);
	oval(c, 0, 4, 307, 65, '#ffd264', 4);
	oval(c, 0, 0, 300, 61, gloss(c, -61, 61, '#fba4a6', '#ffedcb'));
	for (let i = -6; i <= 6; i++) {
		star(c, i * 44, Math.sqrt(1 - (i / 7) ** 2) * 54, 6, '#fffbed');
	}
};

export const toolArt = function(c: Pen, icon: string) {
	switch (icon) {
		case 'salon': case 'brush': case 'battle':
			place(c, 9, -13, .397, .74);
			wand(c);
			if (icon === 'battle') {
				star(c, 29, 24, 35, '#fff878', 2);
				star(c, -62, 10, 25, '#fff995', 2);
			}
			c.restore();
			break;
		case 'curl':
			shape(c, 'M-25 30 Q-29 -16 8 -24 Q36 -29 28 1 C20 26 -4 19 1 4 Q8 -5 14 3 Q18 -7 9 -7 Q-6 -7 -5 19 L-8 32Z', '#ee8445', 4);
			shape(c, 'M-17 22 Q-14 -22 17 -16', '', 6, '#ffe876');
			star(c, 20, 22, 12, '#ffc935', 2);
			break;
		case 'cut':
			for (const d of [-1, 1]) {
				place(c, 0, 0);
				c.scale(d, 1);
				shape(c, 'M-12 14 Q17 -36 27 -32 Q29 -15 -5 19', '#b4ebff', 3.5);
				oval(c, -16, 20, 11, 11, '#ff689d', 4);
				oval(c, -16, 20, 5, 5, '#fff8d5');
				c.restore();
			}
			oval(c, 0, 1, 6, 6, '#ffe54c', 3);
			break;
		case 'grow': case 'dye':
			shape(c, 'M-11 -25 H11 V-8 C48 12 22 34 0 31 C-27 32 -41 7 -11 -8Z', '#fff4ff', 4);
			oval(c, 0, 12, 21, 15, icon === 'grow' ? '#29cbad' : '#ab53eb');
			shape(c, 'M-14 -28 H14 V-18 H-14Z', '#ffa846', 3);
			star(c, 2, 10, 14);
			star(c, 22, -14, 10, '#ffec49', 2);
			break;
		case 'clip':
			place(c, 0, -3, .71, -.18);
			bow(c, '#ff4286');
			c.restore();
			break;
		case 'tea':
			place(c, -4, 7, .51);
			cup(c, '#e53762', 1, .2);
			c.restore();
			break;
		case 'hug': case 'praise': heart(c, 0, 0, 28); star(c, 23, -18, 12); break;
		case 'pet':
			oval(c, 0, 10, 22, 17, '#ffab57', 3);
			for (let j = 0; j < 4; j++) oval(c, j * 16 - 24, j % 3 ? -21 : -12, 7, 9, '#ffbf70', 3);
			heart(c, 0, 10, 10);
			break;
		case 'undo':
			shape(c, 'M-29 -13 L-8 -32 V-20 Q37 -22 24 15 Q18 32 -15 25 V11 Q16 17 13 1 Q13 -8 -8 -6 L-8 5Z', '#72dfdb', 4);
			break;
		case 'settings':
			for (let i = 0; i < 8; i++) {
				c.rotate(Math.PI / 4);
				shape(c, 'M-6 -15 L-6 -30 H6 L6 -15', '#ae5090', 3, '#80305b');
			}
			oval(c, 0, 0, 23, 23, '#ae5090');
			heart(c, 0, 1, 14, '#ff8cba');
			break;
	}
};
const iconCache = new Map<string, string>();
export const iconUrl = function(icon: string): string {
	const cached = iconCache.get(icon);
	if (cached) return cached;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 192;
	const c = canvas.getContext('2d');
	if (!c) return '';
	place(c, 96, 96, 2.4);
	if (icon === 'bunny' || icon === 'fox' || icon === 'squirrel' || icon === 'bear' || icon === 'friends') {
		place(c, -2, 37, .39);
		drawAnimal(c, icon === 'friends' ? 'bunny' : icon, .58, 'idle');
	} else if (icon === 'rose' || icon === 'moon' || icon === 'leaf' || icon === 'pop' || icon === 'dress') {
		const outfit = icon === 'dress' ? 'rose' : icon;
		place(c, 0, -34, .18);
		for (const layer of ['back', 'body', 'sleeves'] as const) drawDress(c, outfit, 1, layer, '#ffe5c0', '#eeac8f');
	} else if (icon === 'berry' || icon === 'mint' || icon === 'violet' || icon === 'honey') {
		place(c, 0, 0, .29);
		pot(c, teas[icon].color);
	} else toolArt(c, icon);
	const url = canvas.toDataURL();
	iconCache.set(icon, url);
	return url;
};
