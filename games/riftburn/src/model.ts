import type { Cue } from './audio';
import type { Kind } from './foes';

export const dt = 1 / 60;
export const dashFrames = 10;
export const windupFrames = 6;
export const dashTrailTime = 0.14;
export const floor = 604;
export const stand = floor - 55;
export const ceiling = stand - 1120;
export const shieldRadius = 83;
export const duration = 60;
export const tau = Math.PI * 2;
export const districts = [
	{ name: 'The Furnace', boss: 'oni', title: 'Goro, the Iron Maw' },
	{ name: 'Moonveil Pass', boss: 'seraph', title: 'Sora, the Hollow Choir' },
	{ name: 'The Rift', boss: 'eclipse', title: 'Eclipse, the Last Sun' },
] as const;
export const upgrades = {
	salvo: ['Starfall', 'Fire an extra seeking bolt with every volley.'],
	orbit: ['Sun Disc', 'Add a blade that circles you and cuts nearby foes.'],
	prism: ['Split Ray', 'Arc a second beam into another target for 55% damage.'],
	crush: ['Quake Heel', 'Finish combos with a shockwave. Fists hit 35% harder.'],
	core: ['Flux Coil', 'Use 22% less power and charge 25% faster.'],
	guard: ['Mirror Shell', 'Shield costs 30% less and reflects twice the damage.'],
	flame: ['Afterimage', 'Dash through foes to hit them with a trail of fire.'],
	comet: ['Comet Rush', 'Wind up, then strike every foe you dash through. Stacks with Afterimage.'],
	leech: ['Blood Moon', 'Heal 1 life every 10 kills. Burn costs 3 less life.'],
	storm: ['Pulse Drive', 'Widen the charge field and hit all ranks on release.'],
	heart: ['Second Wind', 'Gain 20 max life and recover 35 life now.'],
} as const;
export type Skill = keyof typeof upgrades;
const deck: Skill[] = ['salvo', 'orbit', 'prism', 'crush', 'core', 'guard', 'flame', 'leech', 'storm', 'heart', 'comet'];
export interface Point {
	x: number;
	y: number;
}
export interface Vector extends Point {
	vx: number;
	vy: number;
}
export interface Dash {
	direction: Point;
	// Negative frames hold the wind-up. Travel begins on frame zero.
	frame: number;
	cometHits: Set<number> | null;
}
export interface Input extends Point {
	aim: Point | null;
	jump: boolean;
	fly: boolean;
	dash: boolean;
	burn: boolean;
	melee: boolean;
	beam: boolean;
	charge: boolean;
	shield: boolean;
}
export const neutral: Input = {
	x: 0,
	y: 0,
	aim: null,
	jump: false,
	fly: false,
	dash: false,
	burn: false,
	melee: false,
	beam: false,
	charge: false,
	shield: false,
};
export interface Foe extends Vector {
	id: number;
	kind: Kind;
	boss: boolean;
	level: number;
	hp: number;
	max: number;
	r: number;
	timer: number;
	stun: number;
	hurt: number;
	tell: number;
	attack: number;
	direction: Point;
	turn: number;
	tilt: number;
	volley: number;
}
export interface Shot extends Vector {
	enemy: boolean;
	life: number;
	heat?: boolean;
	power: number;
	target: Foe | null;
}
export interface Ray extends Point {
	end: Point;
	fork?: boolean;
	intensity?: number;
	visualWidth?: number;
	width: number;
	enemy: boolean;
}
export interface Spark extends Point {
	kind: 'hit' | 'kill' | 'ring' | 'wind' | 'burn' | 'break' | 'blood' | 'heal' | 'dash' | 'impact';
	t: number;
	size: number;
	heat?: boolean;
	dashY?: number;
	cometEnd?: Point;
	phase?: number;
	seed: number;
}
export interface Run {
	stage: number;
	hard: boolean;
	time: number;
	elapsed: number;
	seed: number;
	serial: number;
	spawn: number;
	foes: Foe[];
	shots: Shot[];
	drops: (Point & { value: number })[];
	sparks: Spark[];
	rays: Ray[];
	trails: { ray: Ray; heat: number; life: number }[];
	cues: Cue[];
	p: ReturnType<typeof createHero> & { dash?: Dash };
	skills: Record<Skill, number>;
	choices: Skill[];
	kills: number;
	hits: number;
	best: number;
	chain: number;
	level: number;
	xp: number;
	score: number;
	freeze: number;
	shake: number;
	camera: number;
	clash: number;
	boss: Foe | null;
	state: 'fight' | 'choose' | 'clear' | 'won' | 'lost';
}

const createHero = function () {
	return {
		x: 0,
		y: stand,
		vx: 0,
		vy: 0,
		facing: 1,
		turn: 1,
		jumps: 0,
		flight: false,
		dodge: 0,
		life: 100,
		max: 100,
		energy: 75,
		powered: true,
		fall: false,
		down: 0,
		inv: 0,
		hurt: 0,
		charge: 0,
		lock: false,
		shield: 0,
		beam: 0,
		burn: 0,
		volley: 0,
		swing: 0,
		lunge: false,
		castAngle: 0,
		cast: 0,
		aimId: 0,
		forkAngle: 0,
		forkReach: 0,
		forkWait: 0,
		shell: 0,
		flare: 0,
		heat: 0,
		step: 0,
		combo: 0,
		queue: 0,
		stride: 0,
	};
};
export const createRun = function (seed: number, hard = false): Run {
	return {
		stage: 0,
		hard,
		time: 0,
		elapsed: 0,
		seed,
		serial: 0,
		spawn: 0,
		foes: [],
		shots: [],
		drops: [],
		sparks: [],
		rays: [],
		trails: [],
		cues: ['wave'],
		p: createHero(),
		skills: {
			salvo: 0,
			orbit: 0,
			prism: 0,
			crush: 0,
			core: 0,
			guard: 0,
			flame: 0,
			comet: 0,
			leech: 0,
			storm: 0,
			heart: 0,
		},
		choices: [],
		kills: 0,
		hits: 0,
		best: 0,
		chain: 0,
		level: 1,
		xp: 0,
		score: 0,
		freeze: 0,
		shake: 0,
		camera: 0,
		clash: 0,
		boss: null,
		state: 'fight',
	};
};
export const district = function (s: Run) {
	return districts[s.stage] ?? districts[0];
};
export const random = function (s: Run) {
	s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
	return s.seed / 4294967296;
};
export const need = function (s: Run) {
	return 7 + 6 * s.level;
};
export const cost = function (s: Run) {
	return 12 - 3 * s.skills.leech;
};
export const output = function (s: Run) {
	const p = s.p;
	if (!p.powered) return 0.65;
	const base = 1 + (s.level - 1) * 0.085 + (0.45 * p.energy) / 100;
	return base * (p.burn > 0 ? (p.life <= p.max * 0.3 ? 2.35 : 1.95) : 1);
};
export const radius = function (s: Run) {
	return 152 + s.skills.storm * 36;
};
export const clamp = function (n: number, lo: number, hi: number) {
	return Math.max(lo, Math.min(hi, n));
};
// Leave the bridge still through a single jump. Ease into following a longer
// climb, keeping the fighter below the HUD even on a vertical dash.
export const viewOffset = function (s: Run): Point {
	const climb = Math.max(0, 400 - s.p.y);
	return { x: 640 - s.camera, y: (climb * climb) / (climb + 140) };
};
export const distance = function (a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
};
export const direction = function (from: Point, to: Point) {
	const d = distance(from, to);
	return d < 0.001 ? { x: 1, y: 0 } : { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
};
export const inRay = function (origin: Point, axis: Point, reach: number, target: Point, radius: number) {
	const dx = target.x - origin.x;
	const dy = target.y - origin.y;
	const along = clamp(dx * axis.x + dy * axis.y, 0, reach);
	return Math.hypot(dx - along * axis.x, dy - along * axis.y) <= radius;
};
// Keep enemies above or below the playfield in range as fallback targets.
// A visible threat should also win against an offscreen beam lock.
export const targetScore = function (from: Point, f: Foe, lift: number) {
	const d = distance(f, from);
	if (d >= 740) return Infinity;
	const y = f.y + lift;
	return y < 80 || y > 640 ? d + 800 : d;
};
export const nearest = function (s: Run, from: Point, exclude?: Foe) {
	let target: Foe | null = null;
	let best = Infinity;
	const lift = viewOffset(s).y;
	for (const f of s.foes) {
		if (f.hp <= 0 || f === exclude) continue;
		const score = targetScore(from, f, lift);
		if (score < best) {
			best = score;
			target = f;
		}
	}
	return target;
};

export const spark = function (s: Run, at: Point, kind: Spark['kind'], size: number) {
	s.sparks.push({
		x: at.x,
		y: at.y,
		kind,
		size,
		heat: !!s.p.burn,
		seed: s.serial + s.elapsed * 7 + s.sparks.length,
		t: 0,
	});
};
export const cue = function (s: Run, sound: Cue) {
	if (!s.cues.includes(sound)) s.cues.push(sound);
};

export const offer = function (s: Run) {
	s.xp -= need(s);
	s.level++;
	const pool = deck.filter(function (skill) {
		if (skill === 'heart') return true;
		const once = skill === 'prism' || skill === 'flame' || skill === 'comet' || skill === 'leech';
		return s.skills[skill] < (once ? 1 : 3);
	});
	s.choices = [];
	while (s.choices.length < 3 && pool.length) {
		const next = pool.splice(Math.floor(random(s) * pool.length), 1)[0];
		if (next) s.choices.push(next);
	}
	s.state = 'choose';
	cue(s, 'level');
};
export const selectSkill = function (s: Run, index: number) {
	const skill = s.choices[index];
	if (s.state !== 'choose' || !skill) return;
	s.skills[skill]++;
	if (skill === 'heart') {
		s.p.max += 20;
		s.p.life = Math.min(s.p.max, s.p.life + 35);
	}
	s.choices = [];
	s.p.inv = Math.max(s.p.inv, 0.65);
	s.state = 'fight';
};
export const advance = function (s: Run) {
	if (s.state !== 'clear') return;
	s.stage++;
	s.time = s.spawn = s.camera = s.clash = s.freeze = s.shake = s.hits = s.chain = 0;
	s.boss = null;
	s.foes = [];
	s.shots = [];
	s.drops = [];
	s.rays = [];
	s.trails = [];
	s.sparks = [];
	const { max, life } = s.p;
	s.p = { ...createHero(), max, life: Math.min(max, life + 30), energy: 100 };
	s.state = 'fight';
	cue(s, 'wave');
};
