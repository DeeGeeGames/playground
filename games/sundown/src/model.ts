import type { Systems } from './systems';
import type { Livelihood } from './livelihood';
import type { Story } from './story';

export type Point = { x: number; y: number; z: number };
export type Site = Point & {
	id: number;
	name: string;
	kind: 'port' | 'planet' | 'wreck' | 'cache';
	color: number;
	taken: boolean;
	risk: number;
	story: string;
};
export type Crew = { id: number; hp: number; xp: number; station: number; perk: number; loyalty: number };
export const crewDefs = [
	{
		name: 'June Calder',
		color: '#ffbc53',
		role: 'Gunner',
		bonus: 'Shorter reloads',
		line: 'I can hear a bad barrel before it splits.',
	},
	{
		name: 'Abel Pike',
		color: '#57f2dd',
		role: 'Engineer',
		bonus: 'Faster shield recovery',
		line: 'That knock is how you know she’s running.',
	},
	{
		name: 'Doc Lark',
		color: '#ffad90',
		role: 'Surgeon',
		bonus: 'Heals the crew after each job',
		line: 'My last clinic had a roof. This’ll do.',
	},
	{
		name: 'Walt Boone',
		color: '#ddacd2',
		role: 'Marshal',
		bonus: 'Deck fighter',
		line: 'They repossessed my badge. Kept the iron.',
	},
	{
		name: 'Hollis Sun',
		color: '#77d9ff',
		role: 'Pilot',
		bonus: 'Sharper steering',
		line: 'I drove an ore train through that gap once.',
	},
	{
		name: 'Vi Morse',
		color: '#ffe2b7',
		role: 'Broker',
		bonus: 'Better contract rates',
		line: 'Nobody ever reads the salvage clause.',
	},
] as const;
export const level = function (c: Crew) {
	return Math.min(5, 1 + Math.floor(c.xp / 100));
};
export const faces = ['Bow', 'Starboard', 'Stern', 'Port'];
export const hulls = [
	{ name: 'Kestrel', role: 'Corvette', hp: 200, shield: 44, hold: 6, guns: 2, bays: 1, price: 0, size: 1, speed: 68 },
	{
		name: 'Saddleback',
		role: 'Frigate',
		hp: 262,
		shield: 54,
		hold: 11,
		guns: 3,
		bays: 2,
		price: 1050,
		size: 1.12,
		speed: 64,
	},
	{
		name: 'Bull Train',
		role: 'Armored hauler',
		hp: 345,
		shield: 68,
		hold: 23,
		guns: 4,
		bays: 3,
		price: 2240,
		size: 1.34,
		speed: 55,
	},
	{
		name: 'Jubilee',
		role: 'Dreadnought',
		hp: 465,
		shield: 80,
		hold: 35,
		guns: 6,
		bays: 4,
		price: 3950,
		size: 1.49,
		speed: 47,
	},
] as const;
export const kits = [
	{ name: 'Copper windings', note: 'One more reactor pip' },
	{ name: 'Field array', note: '+20 shield per facing' },
	{ name: 'Saddle bags', note: '+6 tons of freight' },
	{ name: 'Hot injectors', note: '+20% speed and steering' },
	{ name: 'Trauma lockers', note: 'Half damage to crew on hull hits' },
	{ name: 'Long-haul pumps', note: '45% less fuel burn' },
	{ name: 'Grow beds', note: 'Halve watch rations' },
	{ name: 'Cargo webbing', note: 'Protect trade goods during a tow' },
	{ name: 'Dispatch relay', note: 'Officer orders recharge 20% faster' },
] as const;
export const weapons = [
	{
		name: 'Stampede',
		type: 'cannon',
		arc: 'Broadside',
		wind: 3.6,
		reload: 6,
		range: 1350,
		hit: 74,
		ion: 0.7,
		speed: 525,
		note: 'Four heavy shells tear through bare armor.',
	},
	{
		name: 'Arc light',
		type: 'beam',
		arc: 'Turret',
		wind: 1.7,
		reload: 4.2,
		range: 1100,
		hit: 18,
		ion: 3.2,
		speed: 0,
		note: 'A tracking ion lance strips shields.',
	},
	{
		name: 'Coyote',
		type: 'torpedo',
		arc: 'Seeking',
		wind: 3,
		reload: 13,
		range: 2100,
		hit: 82,
		ion: 0.45,
		speed: 260,
		note: 'Tracks through a turn. Poor against shields.',
	},
	{
		name: 'Briar',
		type: 'scatter',
		arc: 'Broadside',
		wind: 1.3,
		reload: 3,
		range: 640,
		hit: 48,
		ion: 1.1,
		speed: 690,
		note: 'Fast flak for fighting at boarding distance.',
	},
	{
		name: 'Spike',
		type: 'rail',
		arc: 'Bow',
		wind: 5.2,
		reload: 9,
		range: 2150,
		hit: 110,
		ion: 0.85,
		speed: 0,
		note: 'Spinal accelerator. Hold the bow on target.',
	},
	{
		name: 'Bellows',
		type: 'plasma',
		arc: 'Broadside',
		wind: 4,
		reload: 7.5,
		range: 1450,
		hit: 66,
		ion: 1.8,
		speed: 365,
		note: 'Slow bolt burns through all shield types.',
	},
] as const;
export type Weapon = (typeof weapons)[number];
export type Ship = Point & {
	systems: Systems;
	id: number;
	name: string;
	faction: 'player' | 'raider' | 'trader';
	hull: number;
	size: number;
	yaw: number;
	pitch: number;
	roll: number;
	speed: number;
	turn: number;
	lift: number;
	drift: Point;
	hp: number;
	max: number;
	cap: number;
	shields: number[];
	brace: number;
	target: number;
	charge: number;
	weapon: number;
	side: number;
	reload: number[];
	home: Point;
	route: number;
	volley: number;
	salvo: number;
	delay: number;
	locked: Point;
};
export type Shot = Point & {
	source: number;
	aim: number;
	target: number;
	from: Point;
	type: Weapon['type'] | 'pod';
	side: number;
	barrel: number;
	age: number;
	hostile: boolean;
	velocity: Point;
	life: number;
	hit: number;
	ion: number;
};
export type Burst = Point & { kind: 'shield' | 'hull' | 'kill' | 'loot' | 'miss'; size: number; age: number };
export type Job = {
	type: 'freight' | 'bounty' | 'survey' | 'salvage';
	target: number;
	pay: number;
	tons: number;
	goods: string;
	deadline?: number;
};
export type Captain = {
	life: Livelihood;
	cash: number;
	crew: Crew[];
	tiers: number[];
	fitted: number[];
	kits: number[];
	jobs: number;
	kills: number;
	contract: Job | null;
	port: number;
	freed: boolean;
	visits: number[];
	defeated: number[];
};
export type World = {
	story: Story;
	rocks: (Point & { radius: number })[];
	order: { yaw: number; lift: number; time: number };
	player: Ship;
	ships: Ship[];
	parked: Ship[];
	localSites: Site[];
	time: number;
	sites: Site[];
	shots: Shot[];
	bursts: Burst[];
	captain: Captain;
	power: [number, number, number];
	throttle: number;
	boost: boolean;
	spool: number;
	braceWait: number;
	quiet: number;
	shake: number;
	pinned: boolean;
	pulse: number;
	nav: number;
	pilot: boolean;
	invasion: boolean;
	notice: string;
	until: number;
	serial: number;
	reinforcement: number;
};
export const skill = function (w: World, id: number) {
	const c = w.captain.crew.find(v => v.id === id && v.hp > 0);
	return c ? Math.max(0, level(c) + Number(c.perk === 1) + Number(c.loyalty >= 90) - Number(c.loyalty < 35)) : 0;
};
export const frame = function (s: Ship) {
	return hulls[s.hull] ?? hulls[0];
};
export const gun = function (s: Ship) {
	return weapons[s.weapon] ?? weapons[0];
};
export const capacity = function (w: World) {
	return frame(w.player).hold + (w.captain.kits.includes(2) ? 6 : 0);
};
export const clamp = function (x: number, a: number, b: number) {
	return Math.min(b, Math.max(a, x));
};
export const wrap = function (a: number) {
	return Math.atan2(Math.sin(a), Math.cos(a));
};
export const point = function (p: Point): Point {
	return { x: p.x, y: p.y, z: p.z };
};
export const distance = function (a: Point, b: Point) {
	return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
};
export const bearing = function (a: Point, b: Point) {
	return Math.atan2(b.x - a.x, a.z - b.z);
};
export const relative = function (a: Ship, b: Point) {
	return wrap(bearing(a, b) - a.yaw);
};
export const face = function (s: Ship, b: Point) {
	return (Math.round((relative(s, b) * 2) / Math.PI) + 4) % 4;
};
export const tell = function (w: World, text: string, seconds = 4) {
	w.notice = text;
	w.until = w.time + seconds;
};
