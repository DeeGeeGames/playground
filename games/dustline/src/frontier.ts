export const hulls = [
	{ name: 'Morrow', type: 'Gunship', hp: 160, shield: 38, slots: 2, bays: 1, hold: 6, speed: 1, price: 0 },
	{ name: 'Sidewinder', type: 'Cutter', hp: 185, shield: 44, slots: 3, bays: 2, hold: 10, speed: 1.25, price: 1150 },
	{ name: 'Ox Cart', type: 'Hauler', hp: 250, shield: 50, slots: 4, bays: 3, hold: 22, speed: .85, price: 2050 },
	{ name: 'Goliath', type: 'Dreadnought', hp: 320, shield: 65, slots: 5, bays: 4, hold: 30, speed: .72, price: 3650 },
] as const;

export const gear = [
	{ name: 'Faraday coils', use: 'Adds 16 shield to every facing.' },
	{ name: 'Boiler kit', use: 'One extra reactor pip. Resets to guns.' },
	{ name: 'Sawbones rig', use: 'Restore 20 crew HP every jump.' },
	{ name: 'Burn nozzles', use: '25% more speed and turning force.' },
	{ name: 'Cargo sling', use: 'Adds 6 tons of freight capacity.' },
] as const;

export const weapons = [
	{ name: 'Long Tom', type: 'cannon', arc: 'Side', range: 660, wind: 2.6, reload: 5, hit: 44, shield: .8, use: 'Four shells. Breaks bare hull.' },
	{ name: 'Bluejay', type: 'beam', arc: 'All', range: 540, wind: 1.6, reload: 4, hit: 16, shield: 2.4, use: 'Ion beam. Strips shields.' },
	{ name: 'Rattlesnake', type: 'torpedo', arc: 'All', range: 890, wind: 3.4, reload: 10, hit: 54, shield: .42, use: 'Guided torpedo. Best on bare hull.' },
	{ name: 'Buckshot', type: 'scatter', arc: 'Side', range: 380, wind: 1.25, reload: 3.5, hit: 37, shield: 1.15, use: 'Short-range, fast-cycling flak.' },
	{ name: 'High Noon', type: 'rail', arc: 'Bow', range: 820, wind: 3.8, reload: 6, hit: 66, shield: .9, use: 'Spinal railgun. Line up the nose.' },
	{ name: 'Brand', type: 'plasma', arc: 'Side', range: 620, wind: 3.2, reload: 8, hit: 42, shield: 1.65, use: 'Hot plasma. Breaches both layers.' },
] as const;

export type Weapon = typeof weapons[number];
export const marks = ['I', 'II', 'III', 'IV'];
export const damage = function (weapon: Weapon, tier: number) {
	return Math.round(weapon.hit * (1 + (tier - 1) * .32));
};

export const hands = [
	{ name: 'Kit Rojas', role: 'Gunner', skill: 'Faster reloads', station: 3, color: '#ffc15c', line: '“Hear that rattle? That’s the good barrel.”' },
	{ name: 'Bo Clay', role: 'Engineer', skill: 'Shield recovery', station: 2, color: '#5fe5c4', line: '“She’ll hold. Just don’t ask what I used.”' },
	{ name: 'Dr. Nell', role: 'Surgeon', skill: 'Healing on jumps', station: 1, color: '#ffa38c', line: '“Bring them home. I’ll do the rest.”' },
	{ name: 'Hank Bell', role: 'Marshal', skill: 'Deck party damage', station: 1, color: '#da9ad4', line: '“Left my badge three systems back.”' },
	{ name: 'Jin Park', role: 'Pilot', skill: 'Turn rate', station: 0, color: '#80c4ff', line: '“A gap’s a gap. Trust me on this.”' },
	{ name: 'Ada Cross', role: 'Hunter', skill: 'Extra bounty pay', station: 0, color: '#efe2ab', line: '“They owe me more than money.”' },
] as const;
export const faces = ['Bow', 'Starboard', 'Aft', 'Port'];
export const hireCost = 320;
export const sites = [
	{ name: 'Mercy', x: 15, y: 43, color: '#f88546', threat: 1, sky: 'mesa', enemy: 'Tin Jack', story: 'Windmills, red dust and one good well. The water co-op needs a gun.' },
	{ name: 'Cinder', x: 32, y: 17, color: '#f5ba5c', threat: 1, sky: 'ring', enemy: 'The Bailiff', story: 'Wrecks drift in the rings. The toll men still collect from the dead.' },
	{ name: 'Abilene', x: 40, y: 63, color: '#55cfba', threat: 2, sky: 'mesa', enemy: 'Dry Gulch', story: 'Mint fields under glass. A dust storm uncovered a company vault.' },
	{ name: 'Coldwater', x: 64, y: 36, color: '#74beff', threat: 2, sky: 'ice', enemy: 'Moon Dog', story: 'A frozen tug still calls for help. The voice is a century old.' },
	{ name: 'Brass', x: 19, y: 79, color: '#d2ad83', threat: 2, sky: 'ring', enemy: 'Red Jenny', story: 'A broken shipyard turned free port. No questions, no receipts.' },
	{ name: 'Calico', x: 78, y: 75, color: '#ffa880', threat: 3, sky: 'mesa', enemy: 'Catspaw', story: 'The last silver town. Company guns took the lift down to the mines.' },
	{ name: 'Stillwater', x: 87, y: 19, color: '#96a1f2', threat: 3, sky: 'ice', enemy: 'Sundog', story: 'They towed a prison hulk here and cut the engines. Somebody got out.' },
	{ name: 'Last Gate', x: 51, y: 86, color: '#ed5064', threat: 4, sky: 'ring', enemy: 'Iron Tithe', story: 'The company flagship guards the toll relay. One last fight to open the line.' },
] as const;
export type JobKind = 'freight' | 'bounty' | 'wreck' | 'planet';
export type Job = { kind: JobKind; target: number; pay: number; tons: number };
export type Crew = { id: number; hp: number; xp: number; station: number };
export type Run = {
	day: number; port: number; money: number; hull: number; hp: number;
	crew: Crew[]; job: Job | null; fitted: number[]; levels: number[]; gear: number[];
	wins: number; jobs: number; loads: number; surveyed: number[]; hunted: number[]; liberated: boolean; ambush: boolean;
};

export const newRun = function (): Run {
	return {
		day: 1, port: 0, money: 210, hull: 0, hp: hulls[0].hp,
		crew: hands.slice(0, 2).map((h, id) => ({ id, hp: 100, xp: 0, station: h.station })),
		job: null, fitted: [0, 1], levels: [1, 1, 0, 0, 0, 0], gear: [],
		wins: 0, jobs: 0, loads: 0, surveyed: [], hunted: [], liberated: false, ambush: false,
	};
};
export const frame = function (r: Run) { return hulls[r.hull] ?? hulls[0]; };
export const location = function (i: number) { return sites[i] ?? sites[0]; };
export const person = function (i: number) { return hands[i] ?? hands[0]; };
export const level = function (c: Crew) { return Math.min(5, 1 + Math.floor(c.xp / 100)); };
export const skill = function (r: Run, id: number) {
	const c = r.crew.find(member => member.id === id && member.hp > 0);
	return c ? level(c) : 0;
};
export const capacity = function (r: Run) { return frame(r).hold + (r.gear.includes(4) ? 6 : 0); };
export const siteKind = function (i: number) { return location(i).sky === 'mesa' ? 'planet' : 'wreck'; };
export const ready = function (r: Run) { return r.surveyed.length >= 2 && r.hunted.length >= 3 && r.jobs >= 4; };
export const milestone = function (r: Run) {
	if (r.liberated) return 'Free line  ·  ' + r.wins + ' victories  ·  ' + r.jobs + ' jobs';
	if (ready(r)) return 'Break the blockade at Last Gate';
	return 'Free the line  ·  Jobs ' + Math.min(4, r.jobs) + '/4   •   Hunt ' + Math.min(3, r.hunted.length) + '/3   •   Sites ' + Math.min(2, r.surveyed.length) + '/2';
};

export const jobName = { bounty: 'Bounty', planet: 'Survey', wreck: 'Salvage', freight: 'Freight' };
export const tollDue = function (r: Run) { return !r.liberated && r.loads % 2 === 1; };
export const opponent = function (r: Run, port = r.port) {
	if (r.ambush) return 'Tax Cutter';
	if (r.hunted.includes(port)) return port === 7 ? 'Tithe Remnant' : 'Rim Raider';
	return location(port).enemy;
};
export const jobs = function (r: Run): Job[] {
	const ports = sites.map((_, i) => i).filter(i => i !== r.port && i !== 7);
	const next = function (offset: number) { return ports[(r.day + r.port + offset) % ports.length] ?? 0; };
	const load = capacity(r);
	const hunt = [r.port, ...ports].find(i => i !== 7 && !r.hunted.includes(i)) ?? next(3);
	const site = [r.port, ...ports].find(i => i !== 7 && !r.surveyed.includes(i)) ?? next(4);
	return [
		{ kind: 'bounty', target: hunt, tons: 0, pay: 160 + location(hunt).threat * 80 },
		{ kind: siteKind(site), target: site, tons: 0, pay: 180 + location(site).threat * 75 },
		{ kind: 'freight', target: next(1), tons: load, pay: 55 + load * 19 },
		{ kind: 'freight', target: next(2), tons: 3, pay: 65 },
	];
};
export const complete = function (r: Run, kind: JobKind) {
	if (r.job?.kind !== kind || r.job.target !== r.port) return 0;
	const pay = r.job.pay;
	if (kind === 'freight' && r.job.tons > 3) r.loads++;
	r.job = null;
	r.jobs++;
	r.money += pay;
	return pay;
};
export const travel = function (r: Run, target: number) {
	r.port = target;
	r.day++;
	const healing = 6 + 5 * skill(r, 2) + (r.gear.includes(2) ? 20 : 0);
	for (const c of r.crew) c.hp = Math.min(100, c.hp + healing);
	r.ambush = tollDue(r) && r.job?.kind === 'freight' && r.job.target === target && r.job.tons > 3;
	return r.ambush ? 0 : complete(r, 'freight');
};

export const saveKey = 'experiments:dustline:v1';
const integer = function (n: unknown, max = 1e9, min = 0): n is number {
	return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
};
const validJob = function (j: unknown): j is Job | null {
	return j === null || (typeof j === 'object' && j !== null && 'kind' in j && 'target' in j && 'pay' in j && 'tons' in j &&
		(j.kind === 'freight' || j.kind === 'bounty' || j.kind === 'planet' || j.kind === 'wreck') &&
		integer(j.target, 6) && integer(j.pay, 1000) && integer(j.tons, 36));
};
const validCrew = function (c: unknown): c is Crew {
	return typeof c === 'object' && c !== null && 'id' in c && integer(c.id, 5) && 'hp' in c && integer(c.hp, 100) &&
		'xp' in c && integer(c.xp) && 'station' in c && integer(c.station, 3);
};
const list = function (values: unknown, max: number): values is number[] {
	return Array.isArray(values) && values.every(v => integer(v, max)) && new Set(values).size === values.length;
};
export const validRun = function (r: unknown): r is Run {
	if (typeof r !== 'object' || !r || !('hull' in r) || !integer(r.hull, 3)) return false;
	const ship = hulls[r.hull];
	return !!ship && 'day' in r && integer(r.day, 1e7, 1) && 'money' in r && integer(r.money) &&
		'port' in r && integer(r.port, 7) && 'hp' in r && integer(r.hp, ship.hp, 1) &&
		'job' in r && validJob(r.job) && 'liberated' in r && typeof r.liberated === 'boolean' &&
		'ambush' in r && typeof r.ambush === 'boolean' && (!r.ambush || r.job?.kind === 'freight') &&
		'crew' in r && Array.isArray(r.crew) && r.crew.length >= 2 && r.crew.length <= hands.length &&
		r.crew.every(validCrew) && new Set(r.crew.map((c: Crew) => c.id)).size === r.crew.length &&
		'levels' in r && Array.isArray(r.levels) && r.levels.length === weapons.length && r.levels.every(n => integer(n, 4)) &&
		'fitted' in r && list(r.fitted, 5) && r.fitted.length > 0 && r.fitted.length <= ship.slots &&
		r.fitted.every(i => Array.isArray(r.levels) && r.levels[i] > 0) && 'gear' in r && list(r.gear, 4) && r.gear.length <= ship.bays &&
		(r.job?.tons ?? 0) <= ship.hold + (r.gear.includes(4) ? 6 : 0) &&
		'loads' in r && integer(r.loads) && 'wins' in r && integer(r.wins) && 'jobs' in r && integer(r.jobs) && 'surveyed' in r && list(r.surveyed, 7) &&
		'hunted' in r && list(r.hunted, 7);
};
