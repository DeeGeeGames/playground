import { decayWrecks, leaveWreck } from './wrecks';
import ECSpresso from 'ecspresso';
import { specs } from './armory';
import { redMesa } from './battlefields';
import { indexFootprints } from './footprints';
import { createTerrain, kestrel } from './terrain';
import { bearing, clamp, clearPoint, navigation, range } from './sim-space';
import { controls, type Field, type Lane, type Round } from './sim-state';
import { command, orders } from './sim-orders';
import { drive, settle } from './sim-motor';
import { advanceRounds, weapons } from './sim-fire';
import type { Battle, Kind, Order, Point, Sector, Setup, Team, Unit } from './types';

export { sightOrigin, gunOrigin } from './sim-space';

const sector = function (name: string, { x, z }: Point): Sector {
	return { name, x, z, progress: 0, owner: null, contested: false };
};

const roster = function (formation: Setup['formation']): readonly Kind[] {
	return ['vanguard', formation === 'Rapid' ? 'hound' : 'bastion', 'lancer',
		formation === 'Siege' ? 'lancer' : 'hound', 'tank', 'heli', 'soldier', 'soldier', 'soldier', 'turret'];
};

const deploy = function (
	field: Field, kind: Kind, team: Team, lane: Lane, index: number, spawn: Point, slot = field.crew.length,
) {
	const { terrain } = field.battle;
	const yaw = terrain.map === kestrel ? (team === 0 ? 0 : Math.PI) : bearing(spawn, terrain.map.fronts[lane]);
	const squad = kind === 'turret' ? 3 : lane;
	const prefix = (['Alpha', 'Bravo', 'Charlie', 'Guard'] as const)[squad];
	const name = prefix + ' ' + (kind === 'turret' ? lane + 1 : index + 1);
	const unit: Unit = {
		terrain, id: ++field.serial, team, name, squad,
		...(kind === 'soldier' ? { kind, equipped: 0, raised: 1, sights: 0 } : { kind }),
		...spawn, y: terrain.ground(spawn.x, spawn.z) + (kind === 'heli' ? 47 : 0),
		yaw, hull: yaw, pitch: 0, speed: 0, turnRate: 0, slewRate: 0, vx: 0, vz: 0,
		hp: specs[kind].hp, heat: 0, overheated: false, cool: [0, 0], recoil: [0, 0], lockId: null,
		lock: 0, lastHit: -100, order: { type: 'auto' }, kills: 0,
	};
	// The crew and the public roster share one slot across reinforcement waves.
	field.battle.units[slot] = unit;
	field.crew[slot] = {
		unit, lane, index, spawn, replaceAt: 0, pitchRate: 0, climb: 0, target: null, goal: spawn, retreat: false,
		route: { destination: spawn, via: [] }, command: controls(), thinkAt: 0, engageAt: 0, lead: 0, drift: 0, elevation: 0,
		salvos: [null, null],
	};
};

const mobilize = function (setup: Setup) {
	const rounds: Round[] = [];
	const map = setup.map ?? redMesa;
	const terrain = createTerrain(map);
	const mode = setup.mode ?? 'Conquest';
	const battle: Battle = {
		mode, stage: 0, deadline: mode === 'Breakthrough' ? 180 : mode === 'Last Battalion' ? 300 : Infinity,
		terrain,
		time: 0, units: [], scores: [0, 0], losses: [0, 0], winner: null, pilot: null, control: controls(),
		shots: rounds, effects: [],
		sectors: [sector('Refinery', map.fronts[0]), sector('Relay', map.fronts[1]), sector('Depot', map.fronts[2])],
	};
	if (mode === 'Breakthrough') {
		for (const s of battle.sectors) {
			s.owner = 1;
			s.progress = -1;
		}
	}
	const targets = indexFootprints(battle.units, unit => specs[unit.kind].radius);
	const field: Field = { battle, grid: navigation(terrain), targets, setup, crew: [], rounds, seed: setup.seed, serial: 0 };
	// Offsets from each squad leader. Keep the fixed guards in range of the front.
	const positions = [[0, 0], [-36, 52], [35, 77], [36, -18], [-41, -2],
		[52, 32], [-18, 27], [12, 43], [5, 79], [-26, -132]] as const;
	for (const team of [0, 1] as const) {
		const side = team === 0 ? 1 : -1;
		for (const lane of [1, 0, 2] as const) {
			const front = map.fronts[lane];
			const base = team === 0 ? front.south : front.north;
			for (const [index, kind] of roster(team ? 'Balanced' : setup.formation).entries()) {
				const pos = positions[index];
				if (!pos) continue;
				const point = kind === 'turret' && map !== kestrel
					? { x: (front.x + base.x) / 2 - side * 38, z: front.z + side * 290 }
					: { x: base.x + pos[0] * side, z: base.z + pos[1] * side };
				// Defenders concentrate their three permanent guns at the last two lines.
				const guard = map.fronts[lane === 0 ? 1 : 2];
				const emplacement = mode === 'Breakthrough' && team === 1 && kind === 'turret'
					? { x: guard.x + (lane === 2 ? 85 : -85), z: guard.z - 100 } : point;
				const spawn = clearPoint(terrain, emplacement, specs[kind].radius + 2);
				deploy(field, kind, team, lane, index, spawn);
			}
		}
	}
	if (mode === 'Last Battalion') countStrength(battle);
	return field;
};

const reinforce = function (field: Field, dt: number) {
	const b = field.battle;
	for (const [i, d] of field.crew.entries()) {
		const u = d.unit;
		if (u.hp > 0 || u.kind === 'turret') continue;
		if (u.kind === 'heli') {
			const ground = b.terrain.ground(u.x, u.z);
			if (u.y > ground) {
				u.y = Math.max(ground, u.y - dt * 28);
				if (u.y === ground) leaveWreck(u);
			}
		}
		if (b.mode === 'Last Battalion') continue;
		if (!d.replaceAt) d.replaceAt = Math.ceil((b.time + 20) / 18) * 18;
		if (b.time < d.replaceAt) continue;
		let spawn = d.spawn;
		if (b.mode === 'Breakthrough') {
			const rally = u.team === 0 ? b.sectors[b.stage - 1]
				: d.lane < b.stage ? b.terrain.map.fronts[b.stage]?.north : undefined;
			if (rally) {
				spawn = {
					x: rally.x + (d.index % 3 - 1) * 19,
					z: rally.z + (d.lane - 1) * 62 + (Math.floor(d.index / 3) - 1) * 18,
				};
			}
		}
		if (spawn !== d.spawn || b.terrain.wrecks.length) {
			spawn = clearPoint(b.terrain, spawn, specs[u.kind].radius + 2, u.kind === 'heli');
		}
		deploy(field, u.kind, u.team, d.lane, d.index, spawn, i);
	}
};

const countStrength = function (b: Battle) {
	const hp: [number, number] = [0, 0];
	for (const u of b.units) {
		if (u.kind !== 'turret' && u.hp > 0) hp[u.team] += u.hp;
	}
	for (const team of [0, 1] as const) {
		b.scores[team] = Math.round(hp[team] / 100) + 5 * b.sectors.filter(s => s.owner === team).length;
	}
	if (hp[0] && hp[1] && b.time < b.deadline) return;
	const margin = b.scores[0] - b.scores[1] || hp[0] - hp[1] || b.losses[1] - b.losses[0];
	b.winner = hp[0] && (!hp[1] || margin >= 0) ? 0 : 1;
};

const controlSectors = function ({ battle, targets }: Field, dt: number) {
	const radius = 65;
	for (const [index, s] of battle.sectors.entries()) {
		if (battle.mode === 'Breakthrough' && index !== battle.stage) continue;
		const strength: [number, number] = [0, 0];
		const occupants: [Unit | undefined, Unit | undefined] = [undefined, undefined];
		for (const u of targets.near(s, radius)) {
			if (u.hp <= 0 || u.kind === 'turret' || range(u, s) > radius) continue;
			strength[u.team] += u.kind === 'heli' ? .5 : 1;
			occupants[u.team] = u;
		}
		s.contested = strength[0] > 0 && strength[1] > 0;
		const diff = strength[0] - strength[1];
		const rate = Math.sign(diff) * Math.min(2.5, Math.sqrt(Math.abs(diff))) / 8;
		s.progress = clamp(s.progress + rate * dt, -1, 1);
		if (s.owner === 0 && s.progress <= 0 || s.owner === 1 && s.progress >= 0) s.owner = null;
		const captor = s.progress === 1 ? occupants[0] : s.progress === -1 ? occupants[1] : undefined;
		if (captor && s.owner !== captor.team) {
			s.owner = captor.team;
			battle.effects.push({ type: 'capture', kind: 'rifle', unit: captor.id, team: captor.team,
				x: s.x, y: battle.terrain.ground(s.x, s.z), z: s.z });
		}
		if (battle.mode === 'Breakthrough') {
			if (s.owner === 0) {
				s.contested = false;
				battle.stage++;
				if (battle.stage === battle.sectors.length) battle.winner = 0;
				else battle.deadline += 90;
			}
			break;
		}
		if (battle.mode === 'Last Battalion') {
			if (s.owner === null || s.contested) continue;
			for (const u of targets.near(s, radius)) {
				if (u.team !== s.owner || u.hp <= 0 || u.kind === 'soldier' || u.kind === 'turret' || range(u, s) > radius) continue;
				const max = specs[u.kind].hp;
				u.hp = Math.min(max, u.hp + max * .02 * dt);
			}
		} else if (s.owner !== null) battle.scores[s.owner] = Math.min(500, battle.scores[s.owner] + dt);
	}
	if (battle.mode === 'Last Battalion') return countStrength(battle);
	if (battle.mode === 'Breakthrough') {
		if (battle.time >= battle.deadline && battle.winner === null) battle.winner = 1;
		return;
	}
	const [ally, enemy] = battle.scores;
	if (ally >= 500 || enemy >= 500) battle.winner = ally > enemy || ally === enemy && battle.losses[0] <= battle.losses[1] ? 0 : 1;
};

// The ordered roster and ordnance are one fixed-step ECSpresso resource.
// Orders and possession change control ownership, never the underlying clock.
const advance = function (field: Field, dt: number) {
	const { battle, crew } = field;
	if (battle.winner !== null) return;
	battle.time += dt;
	decayWrecks(battle, dt);
	reinforce(field, dt);
	for (const d of crew) {
		if (d.unit.hp <= 0) continue;
		const piloted = d.unit.id === battle.pilot;
		drive(d, piloted ? battle.control : orders(field, d), dt, piloted);
	}
	settle(battle, crew, dt);
	// No more movement this tick. Weapons can still kill indexed units.
	field.targets.rebuild();
	for (const d of crew) {
		if (d.unit.hp > 0) weapons(field, d, d.unit.id === battle.pilot ? battle.control : d.command, dt);
	}
	advanceRounds(field, dt);
	controlSectors(field, dt);
};

export const createBattle = async function (setup: Setup) {
	const field = mobilize(setup);
	const world = ECSpresso.create()
		.withResource('field', field)
		.withFixedTimestep(1 / 60)
		.build();
	world.addSystem('combined-arms').inPhase('fixedUpdate')
		.withResources(['field'])
		.setProcess(function ({ resources, dt }) { advance(resources.field, dt); });
	await world.initialize();
	return {
		battle: field.battle,
		step(dt: number) { if (dt > 0) world.update(dt); },
		issue(ids: readonly number[], order: Order) { command(field, ids, order); },
		dispose() { return world.dispose(); },
	};
};
