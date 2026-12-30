import ECSpresso from 'ecspresso';
import { specs } from './armory';
import { ground } from './terrain';
import { clamp, clearPoint, range } from './sim-space';
import { controls, type Driver, type Field, type Lane, type Round } from './sim-state';
import { command, orders } from './sim-orders';
import { drive, settle } from './sim-motor';
import { advanceRounds, weapons } from './sim-fire';
import type { Battle, Kind, Order, Point, Sector, Setup, Team, Unit } from './types';

export { sightOrigin, gunOrigin } from './sim-space';

const sector = function (name: string, x: number, z: number): Sector {
	return { name, x, z, progress: 0, owner: null, contested: false };
};

const roster = function (formation: Setup['formation']): readonly Kind[] {
	return ['vanguard', formation === 'Rapid' ? 'hound' : 'bastion', 'lancer',
		formation === 'Siege' ? 'lancer' : 'hound', 'tank', 'heli', 'soldier', 'soldier', 'soldier', 'turret'];
};

const deploy = function (
	field: Field, kind: Kind, team: Team, lane: Lane, index: number, spawn: Point,
): Driver {
	const yaw = team === 0 ? 0 : Math.PI;
	const squad = kind === 'turret' ? 3 : lane;
	const prefix = (['Alpha', 'Bravo', 'Charlie', 'Guard'] as const)[squad];
	const name = prefix + ' ' + (kind === 'turret' ? lane + 1 : index + 1);
	const unit: Unit = {
		id: ++field.serial, team, name, squad,
		...(kind === 'soldier' ? { kind, equipped: 0, raised: 1, sights: 0 } : { kind }),
		...spawn, y: ground(spawn.x, spawn.z) + (kind === 'heli' ? 47 : 0),
		yaw, hull: yaw, pitch: 0, speed: 0, turnRate: 0, slewRate: 0, vx: 0, vz: 0,
		hp: specs[kind].hp, heat: 0, overheated: false, cool: [0, 0], recoil: [0, 0], lockId: null,
		lock: 0, lastHit: -100, order: { type: 'auto' }, kills: 0,
	};
	return {
		unit, lane, index, spawn, replaceAt: 0, pitchRate: 0, climb: 0, target: null, goal: spawn, retreat: false,
		route: { destination: spawn, via: [] }, command: controls(), thinkAt: 0, engageAt: 0, lead: 0, drift: 0, elevation: 0,
		salvos: [null, null],
	};
};

const mobilize = function (setup: Setup) {
	const rounds: Round[] = [];
	const battle: Battle = {
		time: 0, units: [], scores: [0, 0], losses: [0, 0], winner: null, pilot: null, control: controls(),
		shots: rounds, effects: [],
		sectors: [sector('Refinery', -330, -65), sector('Relay', 0, 0), sector('Depot', 330, 65)],
	};
	const field: Field = { battle, setup, crew: [], rounds, seed: setup.seed, serial: 0 };
	// Mirrored deployment, with a clear sightline in front of the lead Rig.
	const positions = [[0, 355], [-36, 407], [35, 432], [36, 337], [-41, 353],
		[52, 387], [-18, 382], [12, 398], [5, 434], [-26, 223]] as const;
	for (const team of [0, 1] as const) {
		const side = team === 0 ? 1 : -1;
		for (const lane of [1, 0, 2] as const) {
			for (const [index, kind] of roster(team ? 'Balanced' : setup.formation).entries()) {
				const pos = positions[index];
				if (!pos) continue;
				const spawn = clearPoint({ x: (lane - 1) * 330 + pos[0] * side, z: pos[1] * side }, specs[kind].radius + 2);
				const driver = deploy(field, kind, team, lane, index, spawn);
				field.crew.push(driver);
				battle.units.push(driver.unit);
			}
		}
	}
	return field;
};

const reinforce = function (field: Field, dt: number) {
	const b = field.battle;
	for (const [i, d] of field.crew.entries()) {
		const u = d.unit;
		if (u.hp > 0 || u.kind === 'turret') continue;
		if (u.kind === 'heli') u.y = Math.max(ground(u.x, u.z), u.y - dt * 28);
		if (!d.replaceAt) d.replaceAt = Math.ceil((b.time + 20) / 18) * 18;
		if (b.time < d.replaceAt) continue;
		const replacement = deploy(field, u.kind, u.team, d.lane, d.index, d.spawn);
		field.crew[i] = replacement;
		b.units[i] = replacement.unit;
	}
};

const controlSectors = function (battle: Battle, dt: number) {
	for (const s of battle.sectors) {
		const strength: [number, number] = [0, 0];
		const occupants: [Unit | undefined, Unit | undefined] = [undefined, undefined];
		for (const u of battle.units) {
			if (u.hp <= 0 || u.kind === 'turret' || range(u, s) > 65) continue;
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
				x: s.x, y: ground(s.x, s.z), z: s.z });
		}
		if (s.owner !== null) battle.scores[s.owner] = Math.min(500, battle.scores[s.owner] + dt);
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
	reinforce(field, dt);
	for (const d of crew) {
		if (d.unit.hp <= 0) continue;
		const piloted = d.unit.id === battle.pilot;
		drive(d, piloted ? battle.control : orders(field, d), dt, piloted);
	}
	settle(crew, dt);
	for (const d of crew) {
		if (d.unit.hp > 0) weapons(field, d, d.unit.id === battle.pilot ? battle.control : d.command, dt);
	}
	advanceRounds(field, dt);
	controlSectors(battle, dt);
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
