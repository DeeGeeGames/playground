// Metres and seconds. Y up, yaw zero faces −Z, positive turns right. Pitch up is positive.
export interface Point { x: number; z: number }
export interface Position extends Point { y: number }
export interface Building extends Point { w: number; d: number; h: number }
export type Frame = 'light' | 'medium' | 'heavy';
export type Livery = 'standard' | 'brine' | 'cinder' | 'rime' | 'verdant' | 'umbra';
export type Enemy = Frame | 'boss' | 'tank' | 'drone' | 'turret';
export type Gun = 'rotary' | 'railgun' | 'laser' | 'shotgun' | 'plasma';
export type Weapon = Gun | 'missiles';
export interface Spawn extends Point { kind: Enemy; delay?: number }
export interface Stage extends Point {
	kind: 'clear' | 'hold' | 'extract' | 'destroy' | 'scan' | 'defend';
	label: string;
	radius?: number;
	duration?: number;
	wave: readonly Spawn[];
	radio?: string;
}
export interface Mission {
	training?: boolean;
	crossing?: boolean;
	conditions?: 'stores' | 'heat' | 'frost' | 'roots' | 'storm';
	size: number; // Half width, centered on (0, 0)
	start: Point & { yaw: number };
	buildings: readonly Building[];
	stages: readonly Stage[];
}
export type FireMode = 'split' | 'linked' | 'chain';
export interface Loadout {
	fireMode?: FireMode;
	rack?: 'seekers' | 'rockets';
	frame: Frame;
	livery?: Livery;
	guns: readonly [Gun, Gun];
	armor: number;
	cooling: number;
	power: number;
	ally: boolean;
	wingVeteran?: boolean;
	kit?: boolean;
	difficulty: number;
}
export interface Input {
	// By default the throttle axis changes the cruise setting. Hold uses
	// the axis directly. The brake always wins over either drive mode.
	holdThrottle: boolean;
	lockArms: boolean;
	throttle: number;
	steer: number;
	lookX: number;
	lookY: number;
	// Raw mouse/touch angle *delta* this frame, in radians.
	dx: number;
	dy: number;
	device: 'mouse' | 'pad' | 'touch';
	brake: boolean;
	align: boolean;
	center: boolean;
	mark: boolean;
	group: boolean;
	zoom: boolean;
	vent: boolean;
	primary: boolean;
	secondary: boolean;
	missiles: boolean;
	command: boolean; // rising edge cycles wing orders
}
export type Section = 'core' | 'left' | 'right' | 'legs';
export type Order = 'follow' | 'engage' | 'guard';
export interface Unit extends Position {
	id: number;
	kind: Enemy | 'tower';
	team: 'player' | 'ally' | 'hostile' | 'friendly';
	height: number;
	radius: number;
	hull: number; // leg yaw
	yaw: number; // aim bearing
	pitch: number;
	speed: number; // m/s
	hp: number;
	maxHp: number;
	left: number; // section condition, 0–1
	right: number;
	legs: number;
	flash: number; // impact glow, 0–1
	recoil: number; // 0–1
	charge: number; // attack telegraph, 0–1
	dead: number; // seconds since death, hp <= 0
	cooldown: number;
	target: Unit | null;
	waypoint: Point | null;
	repath: number;
	attack: number;
}
export interface Mount {
	weapon: Weapon;
	ammo: number; // Infinity for laser
	cooldown: number; // seconds
	warning: 'RANGE' | 'BLOCKED' | 'TRAVERSE' | 'MIN RNG' | null;
	spin: number;
	reserve: boolean;
	burn: number;
	beam: { from: Position; to: Position } | null;
	scored: boolean;
	salvo: number;
	salvoTarget: Unit | null;
	rippleIn: number;
}
export interface Projectile extends Position {
	id: number;
	weapon: Weapon;
	source: Unit;
	target: Unit | null;
	vx: number;
	vy: number;
	vz: number;
	life: number;
	damage: number;
	travel: number;
}
export type SimEvent =
	| { kind: 'fire'; source: Unit; weapon: Weapon; from: Position; to: Position; mount: number; pellets?: readonly Position[] }
	| { kind: 'impact'; at: Position; weapon: Weapon }
	| { kind: 'hit'; unit: Unit; source: Unit; at: Position; damage: number; section: Section; broken: boolean }
	| { kind: 'kill'; unit: Unit; source: Unit }
	| { kind: 'radio'; text: string }
	| { kind: 'step' | 'lock' | 'vent' | 'overheat' | 'objective' | 'repair' };
export interface AimRates {
	torso: number; // radians/sec
	arm: number;
}
export interface Sim {
	mission: Mission;
	loadout: Loadout;
	kitReady: boolean;
	player: Unit; // y = ground, eye height in sim.eye
	eye: Position;
	units: Unit[]; // includes player, ally, towers and dead units
	projectiles: Projectile[];
	events: SimEvent[]; // cleared each stepSim
	time: number;
	status: 'active' | 'won' | 'lost';
	reason: string;
	stage: Stage;
	index: number; // current stage (0-based)
	elapsed: number; // seconds in stage
	progress: number; // objective progress 0–1
	order: Order;
	mounts: [Mount, Mount, Mount];
	throttle: number; // −1 to 1
	turnRate: number;
	torsoYaw: number;
	torsoPitch: number;
	yawRates: AimRates;
	pitchRates: AimRates;
	sightYaw: number; // requested bearing, before mechanical limits
	sightPitch: number;
	centering: boolean;
	designated: Unit | null;
	markHeld: boolean;
	groupHeld: boolean;
	shutdown: boolean;
	nextArm: number;
	chainDelay: number;
	heat: number; // 0–100
	vent: number; // seconds left
	zoom: number; // 0–1 blend
	gait: number; // radians
	target: Unit | null; // under reticle / assist
	section: Section;
	lock: number; // missile lock 0–1
	kills: number;
	shots: number;
	hits: number;
	damage: number; // dealt
	gunnery: Map<Weapon, { shots: number; hits: number; damage: number }>;
	stalledTime: number;
	seed: number;
	nextId: number;
	commandHeld: boolean;
	lastCall: number;
	aligning: boolean;
	guard: Point;
	tower: Unit | null;
	pending: Spawn[];
	total: number;
}
