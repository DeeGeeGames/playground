import type { Animal } from './critters';
import type { Dress } from './wardrobe';
import { clamp, type Point } from './ink';

export const animals: readonly Animal[] = ['bunny', 'fox', 'bear', 'squirrel'];
export const names = { bunny: 'Pip', fox: 'Fenn', bear: 'Biscuit', squirrel: 'Maple' };
export const dresses: Record<Dress, string> = { rose: 'Rose', moon: 'Moon', leaf: 'Fairy', pop: 'Pop' };
export const teas = {
	berry: { name: 'Berry', color: '#dd3859', animal: 'bunny' },
	honey: { name: 'Honey', color: '#f19c21', animal: 'bear' },
	mint: { name: 'Mint', color: '#15a287', animal: 'fox' },
	violet: { name: 'Violet', color: '#9548c5', animal: 'squirrel' },
} as const;
export type Tea = keyof typeof teas;
export const palette = [
	['Cherry', '#ab1639', '#ed343e', '#ff633b', '#ffb974'],
	['Peach', '#c0512b', '#ff9327', '#ffcd47', '#fff7bb'],
	['Candy', '#c51c64', '#f44a93', '#ff8ac0', '#ffe3d9'],
	['Lilac', '#562590', '#8850ca', '#c98bff', '#fff0fc'],
	['Ocean', '#194684', '#1d91b5', '#41ddcb', '#d1fff7'],
	['Cocoa', '#522537', '#8a4138', '#bd6645', '#ffbb83'],
	['Midnight', '#24142f', '#372850', '#554172', '#9e88c6'],
] as const;
export const skinTones = [
	['#ffdebf', '#f59a8a'], ['#d58960', '#a34447'], ['#8a493d', '#5a2330'], ['#ffefd9', '#f9b191'],
] as const;
export const tools = {
	brush: 'Brush', curl: 'Curl', cut: 'Snip', grow: 'Grow', dye: 'Dye', clip: 'Clip',
};
export type Tool = keyof typeof tools;
export interface Lock {
	length: number;
	curl: number;
	bend: number;
	color: number;
}
export interface Style {
	locks: Lock[];
	fringe: number;
	clip: number;
	skin: number;
	dress: Dress;
}
export interface Save {
	style: Style;
	friends: Animal[];
	groomed: Animal[];
	wins: number;
	music: boolean;
	sound: boolean;
}
const defaultLocks = function(): Lock[] {
	return Array.from({ length: 12 }, function(_, i) {
		const j = i % 6;
		return { length: [326, 361, 380, 368, 346, 300][j] ?? 320, curl: .22, bend: 0, color: 0 };
	});
};
export const newStyle = function(): Style {
	return { locks: defaultLocks(), fringe: 0, clip: 1, skin: 0, dress: 'rose' };
};
export const key = 'geekys-style-kingdom.v1';
const validAnimal = function(item: unknown): item is Animal {
	return animals.some(function(animal) { return animal === item; });
};
const index = function(n: unknown, size: number): n is number {
	return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n < size;
};
const validLock = function(v: unknown): v is Lock {
	return typeof v === 'object' && v !== null && 'length' in v && 'curl' in v && 'bend' in v && 'color' in v
		&& typeof v.length === 'number' && v.length >= 100 && v.length <= 410
		&& typeof v.curl === 'number' && v.curl >= 0 && v.curl <= 1
		&& typeof v.bend === 'number' && Math.abs(v.bend) <= 90 && index(v.color, palette.length);
};
const validStyle = function(v: unknown): v is Style {
	return typeof v === 'object' && v !== null && 'locks' in v && Array.isArray(v.locks)
		&& v.locks.length === 12 && v.locks.every(validLock) && 'skin' in v && index(v.skin, skinTones.length)
		&& 'fringe' in v && index(v.fringe, palette.length) && 'clip' in v && index(v.clip, 6)
		&& 'dress' in v && typeof v.dress === 'string' && Object.hasOwn(dresses, v.dress);
};
export const readSave = function(): Save | undefined {
	const raw = localStorage.getItem(key);
	if (!raw) return;
	const data: unknown = JSON.parse(raw);
	if (typeof data !== 'object' || !data || !('style' in data) || !validStyle(data.style)
		|| !('friends' in data) || !Array.isArray(data.friends) || !data.friends.every(validAnimal)
		|| !('groomed' in data) || !Array.isArray(data.groomed) || !data.groomed.every(validAnimal)
		|| !('sound' in data) || typeof data.sound !== 'boolean' || !('music' in data) || typeof data.music !== 'boolean'
		|| !('wins' in data) || !index(data.wins, Number.MAX_SAFE_INTEGER)) throw new Error('Invalid keepsake');
	return {
		friends: [...new Set(data.friends)], groomed: [...new Set(data.groomed)], style: data.style,
		sound: data.sound, music: data.music, wins: data.wins,
	};
};

export interface Motion { sway: number; velocity: number }
export const side = function(i: number) { return i < 6 ? -1 : 1; };
// A lock has a fixed root, a brushable middle, and a free springy tip.
export const strand = function(i: number, lock: Lock, swing: number, u: number): Point {
	const j = i % 6;
	const length = lock.length * (1 - .17 * lock.curl);
	const spread = 1 - Math.exp(-u * 5);
	const phase = u * (3 + length / 32) + j * .42;
	const wave = Math.sin(phase) * (lock.curl * 27 + 4) * spread * Math.min(1, length / 210);
	const fan = ((5 - j) * 21 + 29) * clamp(.38 + length / 504, .57, 1);
	return {
		x: side(i) * (97 + (fan - 19) * spread - 20 * u * u + wave + 13 * Math.sin(4 * u) * Math.min(1, length / 200) + lock.bend * u)
			+ swing * u * u,
		y: -145 + length * u,
	};
};
export const brushLock = function(lock: Lock, i: number, tool: Tool, dye: number, p: Point, dx: number, first: boolean) {
	switch (tool) {
		case 'dye': lock.color = dye; break;
		case 'cut': lock.length = clamp((p.y + 145) / (1 - .17 * lock.curl), 100, lock.length); break;
		case 'grow': lock.length = clamp(lock.length + (first ? 82 : 9), 100, 410); break;
		case 'curl': lock.curl = clamp(lock.curl + (first ? .62 : .07)); break;
		case 'brush':
			lock.curl = Math.max(0, lock.curl - .16);
			lock.bend = clamp(lock.bend * .93 + side(i) * dx * .75, -55, 65);
			break;
	}
};
