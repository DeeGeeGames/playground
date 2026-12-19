import { charts } from './contracts';
import { attack, spawn } from './fleet';
import { makeHaulChart, shoreFire } from './haul-charts';
import type { Battle, Chart, Contract, Enemy, Loadout, Orders, Point } from './rules';
import { body, distance, effect, sail, signal } from './towing';

export const contracts: readonly Contract[] = charts;
const north = -Math.PI / 2;
const chartFor = function (index: number) {
	const chart = charts[index];
	if (!chart) throw new RangeError('Unknown contract');
	return chart;
};

const endlessWave = function (b: Battle) {
	const offset = b.wave * 1.15;
	const flagship = b.wave % 4 === 0;
	if (flagship) {
		const index = (b.wave / 4) % 3;
		spawn(b, index === 1 ? 'dredger' : index === 2 ? 'carrier' : 'citadel', 0, -14);
	}
	const roster: readonly Enemy[] = ['skiff', 'gunner', 'skiff', 'ram', 'mortar', 'gunner', 'ram'];
	const count = Math.min(12, 3 + b.wave) - (flagship ? 3 : 0);
	for (let i = 0; i < count; i++) {
		const angle = offset + i * Math.PI * 2 / count;
		const kind = roster[(i + b.wave) % roster.length] ?? 'skiff';
		spawn(b, kind, Math.cos(angle) * 24, Math.sin(angle) * 24);
	}
};

const deploy = function (b: Battle, chart: Chart) {
	b.wave++;
	b.nextWave = 0;
	if (chart.mode === 'endless') endlessWave(b);
	else for (const [kind, x, y] of chart.waves[b.wave - 1] ?? []) spawn(b, kind, x, y);
	if (b.wave > 1) {
		effect(b, 'wave', b.ship);
		if (b.foes.some(foe => foe.boss)) signal(b, b.bossName + ' approaching');
		else signal(b, chart.mode === 'endless' ? 'Wave ' + b.wave : 'Reinforcements');
	}
};

const nearest = function (ship: Point, targets: readonly Point[]) {
	let best: Point | null = null;
	for (const target of targets) {
		if (!best || distance(ship, target) < distance(ship, best)) best = target;
	}
	return best;
};

const objectives = function (b: Battle, chart: Chart) {
	const waves = chart.waves.length;
	const more = b.wave < waves;
	b.goal = nearest(b.ship, b.foes);
	switch (chart.mode) {
		case 'cargo': {
			if (b.cases === waves) return true;
			if (b.cases === b.wave) deploy(b, chart);
			const target = chart.pickups?.[b.cases];
			if (b.foes.length || !target) {
				b.objective = 'Clear patrol  ' + b.wave + ' / ' + waves;
				return false;
			}
			let cargo = b.loot.find(item => item.kind === 'cargo');
			if (!cargo) {
				cargo = { x: target[0], y: target[1], kind: 'cargo' };
				b.loot.push(cargo);
				signal(b, 'Hook the blue case');
				effect(b, 'wave', cargo);
			}
			b.goal = cargo;
			b.objective = 'Recover case  ' + b.wave + ' / ' + waves;
			return false;
		}
		case 'fort': {
			const forts = b.foes.filter(foe => foe.kind === 'tower');
			const total = chart.waves[0]?.filter(([kind]) => kind === 'tower').length ?? 0;
			const sunk = total - forts.length;
			if (forts.length) {
				b.goal = nearest(b.ship, forts);
				b.objective = 'Gun decks  ' + sunk + ' / ' + total;
				if (b.wave < waves - 1 && sunk >= b.wave) deploy(b, chart);
				return false;
			}
			b.objective = 'Sink the relief fleet';
			if (more && !b.foes.length) deploy(b, chart);
			return !b.foes.length;
		}
		case 'convoy': {
			if (!b.convoy) return false;
			b.goal = b.convoy;
			const progress = (b.convoy.x + 23) / 46;
			b.objective = 'Escort  ' + Math.round(100 * progress) + '%';
			if (more && progress * waves >= b.wave) deploy(b, chart);
			return progress >= 1;
		}
		case 'hold': {
			const duration = chart.waters?.duration ?? 60;
			b.objective = 'Hold out  ' + Math.max(0, Math.ceil(duration - b.time)) + 's';
			const interval = chart.waters?.accelerate ? 1 + 0.45 * (1 - b.wave / waves) : 1;
			if (more && b.time >= b.wave * duration / waves * interval) deploy(b, chart);
			return b.time >= duration;
		}
		case 'boss':
		case 'clear':
		case 'endless': {
			if (chart.mode === 'boss' && !more) {
				b.goal = b.foes.find(foe => foe.boss) ?? null;
				b.objective = chart.objective;
				return !b.goal;
			}
			if (chart.mode === 'boss') b.objective = 'Sink the guard  ' + b.wave + ' / ' + (waves - 1);
			else b.objective = chart.mode === 'clear' ? 'Patrol  ' + b.wave + ' / ' + waves : 'Wave  ' + b.wave;
			if (b.foes.length) return false;
			if (!more && chart.mode === 'clear') return true;
			if (!b.nextWave) b.nextWave = b.time + 1.6;
			if (b.time >= b.nextWave) deploy(b, chart);
			return false;
		}
	}
};

const launch = function (mission: number, chart: Chart, loadout: Loadout): Battle {
	const escort = chart.mode === 'convoy';
	const ship = body(escort ? -21 : 0, escort ? 5 : 8, 1.45, 100 + loadout.armor * 20, escort ? 0 : north);
	const b: Battle = {
		mission, chart, loadout: { ...loadout }, time: 0, radius: 30, ship,
		foes: [], islands: chart.islands.map(([x, y, radius]) => ({ x, y, radius })),
		convoy: escort ? body(-23, 0, 2.1, chart.waters ? 260 : mission === 2 ? 160 : 200, 0) : null,
		ball: {
			x: ship.x, y: ship.y, state: 'ready', radius: 1.05,
			charge: 0, direction: ship.angle, distance: 0, hits: new Set(), held: false, queued: false, released: false,
		},
		shots: (chart.mines ?? []).map(([x, y]) => ({ x, y, vx: 0, vy: 0, radius: 0.68, kind: 'mine' })),
		warnings: [], loot: [],
		exit: null, goal: null, extraction: 0, range: loadout.head === 'razor' ? 21 : 17,
		boost: 1, dashing: false, invincible: 0, special: 0, aim: ship.angle,
		objective: chart.objective, message: '', messageTime: 0, bossName: '',
		kills: 0, scrap: 0, cases: 0, score: 0, combo: 0, comboTime: 0, wave: 0,
		result: 'playing', reason: '', events: [],
		nextId: 0, dashTime: 0, dashHits: new Set(), convoyGrace: 0, nextWave: 0,
		nextHazard: chart.waters?.interval ?? 0,
	};
	deploy(b, chart);
	objectives(b, chart);
	return b;
};

export const startBattle = function (mission: number, loadout: Loadout) {
	return launch(mission, chartFor(mission), loadout);
};

export const haulContract = function (seed: number, leg: number): Contract {
	return makeHaulChart(seed, leg);
};

export const startHaul = function (seed: number, leg: number, loadout: Loadout, hp: number) {
	const b = launch(13 + leg, makeHaulChart(seed, leg), loadout);
	b.ship.hp = Math.max(1, Math.min(b.ship.maxHp, hp));
	return b;
};

export const stepBattle = function (b: Battle, orders: Orders, dt: number) {
	if (b.result !== 'playing') return;
	const { chart } = b;
	b.time += dt;
	b.messageTime = Math.max(0, b.messageTime - dt);
	if (b.convoy) {
		const speed = chart.waters?.duration ? 46 / chart.waters.duration : 1.05;
		b.convoy.vx = b.convoy.x < 23 ? speed : 0;
		b.convoy.x = Math.min(23, b.convoy.x + b.convoy.vx * dt);
		b.convoy.flash = Math.max(0, b.convoy.flash - dt * 5);
	}
	if (chart.waters) shoreFire(b, chart.waters);
	sail(b, orders, dt);
	b.foes = b.foes.filter(foe => foe.hp > 0);
	if (b.result !== 'playing') return;
	attack(b, dt);
	if (b.result !== 'playing') return;
	if (!b.exit && objectives(b, chart)) {
		b.exit = { x: chart.exit[0], y: chart.exit[1] };
		b.goal = b.exit;
		b.objective = 'Reach extraction';
		if (b.convoy) b.convoy = null;
		signal(b, 'Channel clear');
		effect(b, 'wave', b.ship);
	}
	if (!b.exit) return;
	b.extraction = distance(b.ship, b.exit) <= 3.5 ? Math.min(1, b.extraction + dt) : 0;
	if (b.extraction === 1) {
		b.result = 'won';
		b.reason = 'Extracted';
		b.score += Math.ceil(b.ship.hp) * 10;
	}
};
